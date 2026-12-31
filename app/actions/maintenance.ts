"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import {
  maintenanceSchema,
  partsRequestItemSchema,
  type MaintenanceInput,
  type PartsRequestItemInput,
} from "@/lib/validations"
import type { ActionResult } from "@/types"
import { auth } from "@/auth"
import { generateNextQuoteNumber } from "@/app/actions/quotes"
import { setMaintenanceCompletedWithQuote } from "@/lib/job-status"
import { isRecurringService, type PreviousService } from "@/lib/maintenance"
import { formatUsage, getUsageInfo } from "@/lib/vehicle-usage"

async function requireAuth() {
  const session = await auth()
  if (!session) throw new Error("Não autenticado")
  return session
}

type ParsedMaintenance = ReturnType<typeof maintenanceSchema.parse>

function toRecordData(data: ParsedMaintenance) {
  const recurring = isRecurringService(data.type)
  return {
    customerId: data.customerId,
    vehicleId: data.vehicleId,
    type: data.type ?? null,
    date: new Date(data.date),
    mileage: data.mileage ?? null,
    description: data.description,
    laborHours: data.laborHours ?? null,
    technicianId: data.technicianId || null,
    notes: data.notes,
    nextServiceDate: recurring && data.nextServiceDate ? new Date(data.nextServiceDate) : null,
    nextServiceMileage: recurring ? (data.nextServiceMileage ?? null) : null,
  }
}

async function createDraftQuote(record: {
  customerId: string
  vehicleId: string
  description: string
}): Promise<string> {
  const settings = await db.workshopSettings.findFirst()
  const number = await generateNextQuoteNumber(settings?.quotePrefix ?? "ORC")
  const quote = await db.quote.create({
    data: {
      number,
      customerId: record.customerId,
      vehicleId: record.vehicleId,
      // Nasce de uma manutenção em aberto, por isso o trabalho já está em curso.
      status: "IN_PROGRESS",
      taxRate: settings?.defaultTaxRate ?? 23,
      laborHourRate: settings?.laborHourRate ?? 50,
      notes: `Manutenção: ${record.description}`,
      terms: settings?.defaultTerms,
    },
  })
  return quote.id
}

function revalidateMaintenance(vehicleId: string, customerId: string) {
  revalidatePath("/manutencoes", "layout")
  revalidatePath("/veiculos")
  revalidatePath(`/veiculos/${vehicleId}`)
  revalidatePath("/orcamentos", "layout")
  revalidatePath("/dashboard")
  revalidatePath(`/clientes/${customerId}`)
}

export async function createMaintenance(
  data: MaintenanceInput & { createQuote?: boolean; parts?: PartsRequestItemInput[] }
): Promise<ActionResult<{ id: string; quoteId?: string }>> {
  await requireAuth()
  const parsed = maintenanceSchema.safeParse(data)
  const parts = partsRequestItemSchema.array().max(100).safeParse(data.parts ?? [])
  if (!parsed.success || !parts.success) return { success: false, error: "Dados inválidos" }

  let quoteId: string | undefined

  if (data.createQuote) {
    quoteId = await createDraftQuote(parsed.data)
  }

  const record = await db.maintenanceRecord.create({
    data: {
      ...toRecordData(parsed.data),
      quoteId: quoteId || parsed.data.quoteId || null,
      partsRequestItems: { create: parts.data },
    },
  })

  if (parsed.data.mileage) {
    await db.vehicle.update({
      where: { id: parsed.data.vehicleId },
      data: { mileage: parsed.data.mileage },
    })
  }

  revalidateMaintenance(parsed.data.vehicleId, parsed.data.customerId)
  return { success: true, data: { id: record.id, quoteId } }
}

export async function updateMaintenance(id: string, data: MaintenanceInput): Promise<ActionResult> {
  await requireAuth()
  const parsed = maintenanceSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  await db.maintenanceRecord.update({
    where: { id },
    data: {
      ...toRecordData(parsed.data),
      quoteId: parsed.data.quoteId || null,
    },
  })

  revalidateMaintenance(parsed.data.vehicleId, parsed.data.customerId)
  return { success: true, data: undefined }
}

// A folha de serviço regista material e mão de obra no orçamento da manutenção;
// se ainda não houver um, cria-o em rascunho.
export async function ensureMaintenanceQuote(id: string): Promise<ActionResult<{ quoteId: string }>> {
  await requireAuth()
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    select: { quoteId: true, customerId: true, vehicleId: true, description: true },
  })
  if (!record) return { success: false, error: "Manutenção não encontrada" }
  if (record.quoteId) return { success: true, data: { quoteId: record.quoteId } }

  const quoteId = await createDraftQuote(record)
  await db.maintenanceRecord.update({ where: { id }, data: { quoteId } })
  revalidateMaintenance(record.vehicleId, record.customerId)
  return { success: true, data: { quoteId } }
}

const MAX_USAGE = 9_999_999

// O contador pode ficar por preencher ao abrir a manutenção e ser lido na oficina.
export async function updateMaintenanceMileage(id: string, mileage: number): Promise<ActionResult> {
  await requireAuth()
  if (!Number.isInteger(mileage) || mileage <= 0 || mileage > MAX_USAGE) {
    return { success: false, error: "Valor inválido" }
  }
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    select: {
      type: true,
      nextServiceMileage: true,
      vehicleId: true,
      customerId: true,
      vehicle: { select: { mileage: true, kind: true } },
    },
  })
  if (!record) return { success: false, error: "Manutenção não encontrada" }
  if (record.nextServiceMileage != null && record.nextServiceMileage <= mileage) {
    return {
      success: false,
      error: `A próxima revisão está marcada para ${formatUsage(record.nextServiceMileage, record.vehicle.kind)}. Corrija-a em Dados.`,
    }
  }

  // Criada sem contador, a revisão ficou sem próxima marcação: propõe-se agora.
  const proposeNext = isRecurringService(record.type) && record.nextServiceMileage == null
  const vehicleIsBehind = record.vehicle.mileage == null || record.vehicle.mileage < mileage

  await db.$transaction([
    db.maintenanceRecord.update({
      where: { id },
      data: {
        mileage,
        ...(proposeNext
          ? { nextServiceMileage: mileage + getUsageInfo(record.vehicle.kind).serviceInterval }
          : {}),
      },
    }),
    ...(vehicleIsBehind
      ? [db.vehicle.update({ where: { id: record.vehicleId }, data: { mileage } })]
      : []),
  ])

  revalidateMaintenance(record.vehicleId, record.customerId)
  return { success: true, data: undefined }
}

export async function updateMaintenanceNotes(id: string, notes: string): Promise<ActionResult> {
  await requireAuth()
  if (typeof notes !== "string" || notes.length > 20000) {
    return { success: false, error: "Dados inválidos" }
  }
  await db.maintenanceRecord.update({ where: { id }, data: { notes: notes.trim() || null } })
  revalidatePath(`/manutencoes/${id}`)
  return { success: true, data: undefined }
}

export async function setMaintenanceCompleted(id: string, completed: boolean): Promise<ActionResult> {
  await requireAuth()
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    select: { vehicleId: true, customerId: true, quoteId: true, quote: { select: { status: true } } },
  })
  if (!record) return { success: false, error: "Manutenção não encontrada" }
  if (!completed && record.quote?.status === "PAID") {
    return { success: false, error: "O orçamento está pago. Anule o pagamento antes de reabrir." }
  }

  await setMaintenanceCompletedWithQuote({ id, quoteId: record.quoteId }, completed)

  revalidateMaintenance(record.vehicleId, record.customerId)
  return { success: true, data: undefined }
}

export async function deleteMaintenance(id: string): Promise<ActionResult> {
  await requireAuth()
  await db.maintenanceRecord.delete({ where: { id } })
  revalidatePath("/manutencoes")
  revalidatePath("/veiculos")
  return { success: true, data: undefined }
}

export async function getMaintenanceRecords(filters?: {
  search?: string
  vehicleId?: string
  customerId?: string
  status?: "OPEN" | "COMPLETED"
}) {
  await requireAuth()
  return db.maintenanceRecord.findMany({
    where: {
      AND: [
        filters?.status ? { status: filters.status } : {},
        filters?.vehicleId ? { vehicleId: filters.vehicleId } : {},
        filters?.customerId ? { customerId: filters.customerId } : {},
        filters?.search
          ? {
              OR: [
                { description: { contains: filters.search, mode: "insensitive" } },
                { vehicle: { plate: { contains: filters.search, mode: "insensitive" } } },
                { customer: { name: { contains: filters.search, mode: "insensitive" } } },
              ],
            }
          : {},
      ],
    },
    include: {
      customer: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true, kind: true } },
      technician: { select: { id: true, name: true } },
      quote: {
        select: {
          id: true,
          number: true,
          status: true,
          items: {
            select: { description: true, quantity: true, unitPrice: true, discountPct: true },
          },
          laborItems: {
            select: { description: true, hours: true, total: true },
          },
        },
      },
      partsRequestItems: { orderBy: { createdAt: "asc" } },
    },
    orderBy: { date: "desc" },
  })
}

// Serviços anteriores do veículo com material faturado, do mais recente para o mais antigo.
export async function getPreviousServices(
  vehicleId: string,
  excludeQuoteId?: string
): Promise<PreviousService[]> {
  await requireAuth()

  const quotes = await db.quote.findMany({
    where: {
      vehicleId,
      items: { some: {} },
      ...(excludeQuoteId ? { id: { not: excludeQuoteId } } : {}),
    },
    select: {
      id: true,
      number: true,
      createdAt: true,
      notes: true,
      items: {
        select: { description: true, reference: true, quantity: true },
        orderBy: { description: "asc" },
      },
      maintenanceRecords: {
        select: { date: true, mileage: true, description: true, type: true },
        orderBy: { date: "desc" },
        take: 1,
      },
    },
  })

  return quotes
    .map((quote) => {
      const record = quote.maintenanceRecords[0]
      return {
        quoteId: quote.id,
        quoteNumber: quote.number,
        date: record?.date ?? quote.createdAt,
        mileage: record?.mileage ?? null,
        description: record?.description ?? quote.notes ?? "",
        type: record?.type ?? null,
        parts: quote.items.map((item) => ({
          description: item.description.trim(),
          reference: item.reference,
          quantity: Number(item.quantity),
        })),
      }
    })
    .sort((a, b) => b.date.getTime() - a.date.getTime())
}
