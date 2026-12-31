"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { assignInvoiceItemSchema, type AssignInvoiceItemInput } from "@/lib/validations"
import type { ActionResult } from "@/types"
import { auth } from "@/auth"

async function requireAuth() {
  const session = await auth()
  if (!session) throw new Error("Não autenticado")
  return session
}

export async function getUnassignedItems() {
  await requireAuth()
  return db.extractedInvoiceItem.findMany({
    where: { status: "UNASSIGNED" },
    include: {
      uploadedDocument: true,
      customer: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      quote: { select: { id: true, number: true } },
      stockItem: { select: { id: true, name: true } },
      maintenanceRecord: { select: { id: true, description: true, date: true } },
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function getAllExtractedItems(status?: string) {
  await requireAuth()
  return db.extractedInvoiceItem.findMany({
    where: status && status !== "ALL" ? { status: status as never } : undefined,
    include: {
      uploadedDocument: { include: { image: { select: { documentId: true } } } },
      customer: { select: { id: true, name: true } },
      vehicle: { select: { id: true, plate: true, brand: true, model: true } },
      quote: { select: { id: true, number: true } },
      stockItem: { select: { id: true, name: true } },
      maintenanceRecord: { select: { id: true, description: true, date: true } },
    },
    orderBy: { createdAt: "desc" },
  })
}

export async function assignInvoiceItems(data: AssignInvoiceItemInput): Promise<ActionResult> {
  await requireAuth()
  const parsed = assignInvoiceItemSchema.safeParse(data)
  if (!parsed.success) return { success: false, error: "Dados inválidos" }

  const { items, customerId, vehicleId, quoteId, maintenanceRecordId } = parsed.data
  const itemIds = items.map((i) => i.id)

  await db.extractedInvoiceItem.updateMany({
    where: { id: { in: itemIds } },
    data: {
      status: "ASSIGNED",
      customerId: customerId || null,
      vehicleId: vehicleId || null,
      quoteId: quoteId || null,
      maintenanceRecordId: maintenanceRecordId || null,
    },
  })

  if (quoteId) {
    const extractedItems = await db.extractedInvoiceItem.findMany({
      where: { id: { in: itemIds } },
      include: { uploadedDocument: { select: { id: true, invoiceRef: true, invoiceDate: true } } },
    })

    for (const item of extractedItems) {
      const option = items.find((i) => i.id === item.id)
      const customerDiscountApplied = option?.customerDiscountApplied ?? false

      const listPrice = Number(item.unitPrice)
      const purchaseUnitPrice = item.purchaseUnitPrice !== null ? Number(item.purchaseUnitPrice) : listPrice
      const discountPct = customerDiscountApplied ? (Number(item.supplierDiscountPct) || 0) : 0
      // unitPrice always stored as list price; discountPct reflects what the client gets
      const effectivePrice = listPrice * (1 - discountPct / 100)
      const total = Number(item.quantity) * effectivePrice * (1 + (Number(item.taxRate) || 0) / 100)

      await db.quoteItem.create({
        data: {
          quoteId,
          description: item.description,
          reference: item.reference,
          quantity: item.quantity,
          unitPrice: listPrice,
          discountPct,
          costPrice: purchaseUnitPrice,
          purchaseUnitPrice: purchaseUnitPrice,
          customerDiscountApplied,
          taxRate: item.taxRate ?? 23,
          total,
          supplierInvoiceRef: item.uploadedDocument.invoiceRef ?? null,
          purchaseDate: item.uploadedDocument.invoiceDate ?? null,
          uploadedDocumentId: item.uploadedDocument.id,
          extractedInvoiceItemId: item.id,
        },
      })
    }

    // Recalculate quote totals
    const quote = await db.quote.findUnique({
      where: { id: quoteId },
      include: { items: true, laborItems: true },
    })
    if (quote) {
      const itemsSubtotal = quote.items.reduce((acc, i) => {
        const discountedPrice = Number(i.unitPrice) * (1 - Number(i.discountPct) / 100)
        return acc + Number(i.quantity) * discountedPrice
      }, 0)
      const laborSubtotal = quote.laborItems.reduce((acc, i) => acc + Number(i.total), 0)
      const subtotal = itemsSubtotal + laborSubtotal - Number(quote.discount)
      const itemsTax = quote.items.reduce((acc, i) => {
        const discountedPrice = Number(i.unitPrice) * (1 - Number(i.discountPct) / 100)
        return acc + Number(i.quantity) * discountedPrice * (Number(i.taxRate) / 100)
      }, 0)
      await db.quote.update({
        where: { id: quoteId },
        data: { subtotal, taxAmount: itemsTax, total: subtotal + itemsTax },
      })
    }
    revalidatePath(`/orcamentos/${quoteId}`)
  }

  revalidatePath("/pecas-por-atribuir")
  return { success: true, data: undefined }
}

export async function ignoreInvoiceItem(id: string): Promise<ActionResult> {
  await requireAuth()
  await db.extractedInvoiceItem.update({
    where: { id },
    data: { status: "IGNORED" },
  })
  revalidatePath("/pecas-por-atribuir")
  return { success: true, data: undefined }
}

export async function restoreInvoiceItem(id: string): Promise<ActionResult> {
  await requireAuth()
  const { count } = await db.extractedInvoiceItem.updateMany({
    where: { id, status: "IGNORED" },
    data: { status: "UNASSIGNED" },
  })
  if (count === 0) return { success: false, error: "Este artigo já não está ignorado" }
  revalidatePath("/pecas-por-atribuir")
  return { success: true, data: undefined }
}

// Material de fatura que fica na oficina: dá entrada num artigo de stock
// existente ou cria um novo, e a linha fica atribuída a esse artigo.
export async function addInvoiceItemToStock(
  id: string,
  stockItemId?: string
): Promise<ActionResult<{ name: string; quantity: number }>> {
  await requireAuth()

  const result = await db.$transaction(async (tx) => {
    // Dois toques seguidos não podem dar entrada duas vezes.
    const { count } = await tx.extractedInvoiceItem.updateMany({
      where: { id, status: "UNASSIGNED" },
      data: { status: "ASSIGNED" },
    })
    if (count === 0) return null

    const line = await tx.extractedInvoiceItem.findUniqueOrThrow({
      where: { id },
      include: { uploadedDocument: { select: { invoiceRef: true, supplierName: true } } },
    })
    const costPrice = line.purchaseUnitPrice ?? line.unitPrice

    const existing = stockItemId ? await tx.stockItem.findUnique({ where: { id: stockItemId } }) : null
    if (stockItemId && !existing) throw new Error("Artigo de stock não encontrado")
    const item =
      existing ??
      (await tx.stockItem.create({
        data: {
          name: line.description,
          supplierRef: line.reference,
          supplier: line.uploadedDocument.supplierName,
          costPrice,
          salePrice: line.unitPrice,
          quantity: 0,
          status: "OUT_OF_STOCK",
        },
      }))

    const quantity = Number(item.quantity) + Number(line.quantity)
    await tx.stockItem.update({
      where: { id: item.id },
      data: {
        quantity,
        status: quantity <= 0 ? "OUT_OF_STOCK" : quantity <= Number(item.minQuantity) ? "LOW" : "AVAILABLE",
      },
    })
    const invoiceRef = line.uploadedDocument.invoiceRef
    await tx.stockMovement.create({
      data: {
        stockItemId: item.id,
        type: "IN",
        quantity: line.quantity,
        notes: invoiceRef ? `Fatura ${invoiceRef}` : "Entrada por fatura",
      },
    })
    await tx.extractedInvoiceItem.update({ where: { id }, data: { stockItemId: item.id } })
    return { name: item.name, quantity }
  })

  if (!result) return { success: false, error: "Este artigo já não está por atribuir" }
  revalidatePath("/pecas-por-atribuir")
  revalidatePath("/stock", "layout")
  revalidatePath("/dashboard")
  return { success: true, data: result }
}

export async function updateExtractedItem(
  id: string,
  data: {
    description?: string
    reference?: string
    quantity?: number
    unitPrice?: number
    supplierDiscountPct?: number
    purchaseUnitPrice?: number
    taxRate?: number
    total?: number
  }
): Promise<ActionResult> {
  await requireAuth()
  await db.extractedInvoiceItem.update({
    where: { id },
    // Guardar é a revisão manual: o aviso da leitura automática deixa de se aplicar.
    data: { ...data, needsReview: false, reviewReason: null },
  })
  revalidatePath("/pecas-por-atribuir")
  return { success: true, data: undefined }
}
