import { db } from "@/lib/db"
import { syncPaidStatus } from "@/lib/job-status"

export async function recalculateQuoteTotals(quoteId: string) {
  const quote = await db.quote.findUnique({
    where: { id: quoteId },
    include: { items: true, laborItems: true },
  })
  if (!quote) return

  const itemsSubtotal = quote.items.reduce((acc, item) => {
    const discountedPrice = Number(item.unitPrice) * (1 - Number(item.discountPct) / 100)
    return acc + Number(item.quantity) * discountedPrice
  }, 0)
  const laborSubtotal = quote.laborItems.reduce((acc, item) => acc + Number(item.total), 0)
  const subtotal = itemsSubtotal + laborSubtotal - Number(quote.discount)
  const itemsTax = quote.items.reduce((acc, item) => {
    const discountedPrice = Number(item.unitPrice) * (1 - Number(item.discountPct) / 100)
    return acc + Number(item.quantity) * discountedPrice * (Number(item.taxRate) / 100)
  }, 0)
  const total = subtotal + itemsTax

  await db.quote.update({
    where: { id: quoteId },
    data: { subtotal, taxAmount: itemsTax, total },
  })
  await syncPaidStatus(quoteId)
}
