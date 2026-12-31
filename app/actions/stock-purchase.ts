"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { auth } from "@/auth"
import { stockPurchaseItemSchema, type StockPurchaseItemInput } from "@/lib/validations"
import type { ActionResult } from "@/types"

async function requireAuth() {
  const session = await auth()
  if (!session) throw new Error("Não autenticado")
}

function revalidate() {
  revalidatePath("/pedido-pecas")
  revalidatePath("/stock", "layout")
  revalidatePath("/dashboard")
}

export async function getStockPurchaseItems() {
  await requireAuth()
  const items = await db.stockPurchaseItem.findMany({ orderBy: { createdAt: "asc" } })
  return items.map((item) => ({
    id: item.id,
    description: item.description,
    reference: item.reference,
    quantity: Number(item.quantity),
    isNew: item.stockItemId === null,
  }))
}

export async function addStockPurchaseItem(input: StockPurchaseItemInput): Promise<ActionResult> {
  await requireAuth()
  const parsed = stockPurchaseItemSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  await db.stockPurchaseItem.create({ data: parsed.data })
  revalidate()
  return { success: true, data: undefined }
}

export async function removeStockPurchaseItem(id: string): Promise<ActionResult> {
  await requireAuth()
  await db.stockPurchaseItem.deleteMany({ where: { id } })
  revalidate()
  return { success: true, data: undefined }
}

// Material comprado: entra no stock (artigo existente ou novo) e sai da lista de compras.
export async function receiveStockPurchaseItem(id: string): Promise<ActionResult<{ name: string; quantity: number }>> {
  await requireAuth()

  const result = await db.$transaction(async (tx) => {
    const line = await tx.stockPurchaseItem.findUnique({ where: { id } })
    if (!line) return null
    // Dois toques seguidos não podem dar entrada duas vezes.
    const { count } = await tx.stockPurchaseItem.deleteMany({ where: { id } })
    if (count === 0) return null

    const existing = line.stockItemId ? await tx.stockItem.findUnique({ where: { id: line.stockItemId } }) : null
    const item =
      existing ??
      (await tx.stockItem.create({
        data: { name: line.description, supplierRef: line.reference, quantity: 0, status: "OUT_OF_STOCK" },
      }))

    const quantity = Number(item.quantity) + Number(line.quantity)
    await tx.stockItem.update({
      where: { id: item.id },
      data: { quantity, status: quantity <= Number(item.minQuantity) ? "LOW" : "AVAILABLE" },
    })
    await tx.stockMovement.create({
      data: { stockItemId: item.id, type: "IN", quantity: line.quantity, notes: "Compra para stock" },
    })
    return { name: item.name, quantity }
  })

  if (!result) return { success: false, error: "Esta linha já não está na lista" }
  revalidate()
  return { success: true, data: result }
}
