"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { maintenanceSchema, type MaintenanceInput } from "@/lib/validations"
import type { ActionResult } from "@/types"
import { auth } from "@/auth"
import { generateNextQuoteNumber } from "@/app/actions/quotes"
import { recalculateQuoteTotals } from "@/lib/quote-totals"
import {
  MAINTENANCE_TYPES,
  getMaintenanceTypeLabel,
  isEngineOil,
  isRecurringService,
  isServicePart,
  type MaintenanceTypeValue,
} from "@/lib/maintenance"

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

function revalidateMaintenance(vehicleId: string, customerId: string) {
  revalidatePath("/manutencoes")
  revalidatePath("/veiculos")
  revalidatePath(`/veiculos/${vehicleId}`)
  revalidatePath(`/clientes/${customerId}`)
}

// Copia para o orçamento novo as peças escolhidas de um serviço anterior do mesmo veículo.
async function copyPartsToQuote(quoteId: string, vehicleId: string, partItemIds: string[]) {
  if (partItemIds.length === 0) return
  const parts = await db.quoteItem.findMany({
    where: { id: { in: partItemIds }, quote: { vehicleId } },
  })
  if (parts.length === 0) return

  await db.quoteItem.createMany({
    data: parts.map((part) => {
      const quantity = Number(part.quantity)
      const unitPrice = Number(part.unitPrice)
      const discountPct = Number(part.discountPct)
      const taxRate = Number(part.taxRate)
      return {
        quoteId,
        description: part.description,
        reference: part.reference,
        quantity,
        unitPrice,
        discountPct,
        taxRate,
        total: quantity * unitPrice * (1 - discountPct / 100) * (1 + taxRate / 100),
      }
    }),
  })
  await recalculateQuoteTotals(quoteId)
}

export async function createMaintenance(
  data: MaintenanceInput & { createQuote?: boolean; partItemIds?: string[] }
): Promise<ActionResult<{ id: string; quoteId?: string }>> {
  await requireAuth()
  const parsed = maintenanceSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  let quoteId: string | undefined

  if (data.createQuote) {
    const settings = await db.workshopSettings.findFirst()
    const prefix = settings?.quotePrefix ?? "ORC"
    const number = await generateNextQuoteNumber(prefix)

    const quote = await db.quote.create({
      data: {
        number,
        customerId: parsed.data.customerId,
        vehicleId: parsed.data.vehicleId,
        status: "DRAFT",
        taxRate: settings?.defaultTaxRate ?? 23,
        laborHourRate: settings?.laborHourRate ?? 50,
        discount: 0,
        subtotal: 0,
        taxAmount: 0,
        total: 0,
        notes: `Manutenção: ${parsed.data.description}`,
        terms: settings?.defaultTerms,
      },
    })

    quoteId = quote.id
    const partItemIds = Array.isArray(data.partItemIds)
      ? data.partItemIds.filter((id) => typeof id === "string")
      : []
    await copyPartsToQuote(quote.id, parsed.data.vehicleId, partItemIds)
  }

  const record = await db.maintenanceRecord.create({
    data: {
      ...toRecordData(parsed.data),
      quoteId: quoteId || parsed.data.quoteId || null,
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

export async function setMaintenanceCompleted(id: string, completed: boolean): Promise<ActionResult> {
  await requireAuth()
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    select: { vehicleId: true, customerId: true },
  })
  if (!record) return { success: false, error: "Manutenção não encontrada" }

  await db.maintenanceRecord.update({
    where: { id },
    data: completed
      ? { status: "COMPLETED", completedAt: new Date() }
      : { status: "OPEN", completedAt: null },
  })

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
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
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
    },
    orderBy: { date: "desc" },
  })
}

export interface PartsSuggestion {
  source: {
    date: Date
    mileage: number | null
    description: string
    typeLabel: string | null
    quoteNumber: string
  }
  parts: {
    id: string
    description: string
    reference: string | null
    quantity: number
    unitPrice: number
    discountPct: number
  }[]
}

// Peças a pedir para uma revisão, tiradas do último serviço equivalente do veículo.
export async function getPartsSuggestion(
  vehicleId: string,
  type: string
): Promise<PartsSuggestion | null> {
  await requireAuth()
  if (!isRecurringService(type) || !MAINTENANCE_TYPES.includes(type as MaintenanceTypeValue)) {
    return null
  }
  const serviceType = type as MaintenanceTypeValue

  const records = await db.maintenanceRecord.findMany({
    where: { vehicleId, quote: { items: { some: {} } } },
    orderBy: { date: "desc" },
    select: {
      date: true,
      mileage: true,
      description: true,
      type: true,
      quote: {
        select: {
          number: true,
          items: {
            select: {
              id: true,
              description: true,
              reference: true,
              quantity: true,
              unitPrice: true,
              discountPct: true,
            },
            orderBy: { description: "asc" },
          },
        },
      },
    },
  })

  const candidates = records.flatMap((record) => {
    if (!record.quote) return []
    const parts = record.quote.items.filter((item) => isServicePart(item, serviceType))
    const hasOil = parts.some(isEngineOil)
    // Um serviço sem tipo só conta se as peças mostrarem que foi mesmo uma revisão.
    const looksLikeService =
      serviceType === "OIL_CHANGE" ? hasOil : hasOil && parts.some((p) => !isEngineOil(p) && /filtro/i.test(p.description))
    const sameType = record.type === serviceType
    if (parts.length === 0 || (!sameType && !looksLikeService)) return []
    return [{ record, quote: record.quote, parts, sameType }]
  })

  const match = candidates.find((c) => c.sameType) ?? candidates[0]
  if (!match) return null

  return {
    source: {
      date: match.record.date,
      mileage: match.record.mileage,
      description: match.record.description,
      typeLabel: getMaintenanceTypeLabel(match.record.type),
      quoteNumber: match.quote.number,
    },
    parts: match.parts.map((part) => ({
      id: part.id,
      description: part.description,
      reference: part.reference,
      quantity: Number(part.quantity),
      unitPrice: Number(part.unitPrice),
      discountPct: Number(part.discountPct),
    })),
  }
}
