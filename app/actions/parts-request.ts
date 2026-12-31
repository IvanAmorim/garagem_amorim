"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { auth } from "@/auth"
import { partsRequestItemSchema, type PartsRequestItemInput } from "@/lib/validations"
import type { ActionResult } from "@/types"

async function requireAuth() {
  const session = await auth()
  if (!session) throw new Error("Não autenticado")
}

// Mexer no pedido de peças conta como atividade na manutenção.
async function touchMaintenance(maintenanceRecordId: string) {
  await db.maintenanceRecord.update({
    where: { id: maintenanceRecordId },
    data: { updatedAt: new Date() },
  })
  revalidatePath("/pedido-pecas")
  revalidatePath("/manutencoes", "layout")
  revalidatePath("/dashboard")
}

export async function addPartsRequestItems(
  maintenanceRecordId: string,
  items: PartsRequestItemInput[]
): Promise<ActionResult> {
  await requireAuth()
  const parsed = partsRequestItemSchema.array().min(1).max(100).safeParse(items)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  const record = await db.maintenanceRecord.findUnique({
    where: { id: maintenanceRecordId },
    select: { id: true },
  })
  if (!record) return { success: false, error: "Manutenção não encontrada" }

  await db.partsRequestItem.createMany({
    // O que vem do stock já existe na oficina, por isso não fica por comprar.
    data: parsed.data.map((item) => ({ ...item, purchased: item.fromStock === true, maintenanceRecordId })),
  })
  await touchMaintenance(maintenanceRecordId)
  return { success: true, data: undefined }
}

export async function getStockOptions() {
  await requireAuth()
  const items = await db.stockItem.findMany({
    orderBy: { name: "asc" },
    select: { id: true, name: true, internalRef: true, supplierRef: true, brand: true, quantity: true },
  })
  return items.map((item) => ({ ...item, quantity: Number(item.quantity) }))
}

export async function setPartsRequestItemPurchased(
  id: string,
  purchased: boolean
): Promise<ActionResult> {
  await requireAuth()
  const item = await db.partsRequestItem.update({
    where: { id },
    data: { purchased: purchased === true },
  })
  await touchMaintenance(item.maintenanceRecordId)
  return { success: true, data: undefined }
}

export async function removePartsRequestItem(id: string): Promise<ActionResult> {
  await requireAuth()
  const item = await db.partsRequestItem.delete({ where: { id } })
  await touchMaintenance(item.maintenanceRecordId)
  return { success: true, data: undefined }
}

export async function deletePartsRequest(maintenanceRecordId: string): Promise<ActionResult> {
  await requireAuth()
  const { count } = await db.partsRequestItem.deleteMany({ where: { maintenanceRecordId } })
  if (count > 0) await touchMaintenance(maintenanceRecordId)
  return { success: true, data: undefined }
}

// Manutenções em aberto que têm pedido de peças. `includeId` junta uma que ainda
// não tem peças, para se poder começar o pedido dela.
export async function getOpenPartsRequests(includeId?: string) {
  await requireAuth()
  return db.maintenanceRecord.findMany({
    where: {
      status: "OPEN",
      OR: [{ partsRequestItems: { some: {} } }, ...(includeId ? [{ id: includeId }] : [])],
    },
    orderBy: { date: "desc" },
    select: {
      id: true,
      date: true,
      description: true,
      type: true,
      quoteId: true,
      customer: { select: { name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true, year: true, engineCode: true } },
      partsRequestItems: { orderBy: { createdAt: "asc" } },
    },
  })
}
