"use server"

import { revalidatePath } from "next/cache"
import { db } from "@/lib/db"
import { auth } from "@/auth"
import { quotePaymentSchema, type QuotePaymentInput } from "@/lib/validations"
import { paymentSummary } from "@/lib/quote-status"
import { syncPaidStatus } from "@/lib/job-status"
import { formatCurrency } from "@/lib/utils"
import type { ActionResult } from "@/types"

async function requireAuth() {
  const session = await auth()
  if (!session) throw new Error("Não autenticado")
}

function revalidate(quoteId: string) {
  revalidatePath("/orcamentos")
  revalidatePath(`/orcamentos/${quoteId}`)
  revalidatePath("/manutencoes", "layout")
  revalidatePath("/veiculos", "layout")
  revalidatePath("/dashboard")
}

export async function addQuotePayment(quoteId: string, input: QuotePaymentInput): Promise<ActionResult> {
  await requireAuth()
  const parsed = quotePaymentSchema.safeParse(input)
  if (!parsed.success) return { success: false, error: "Valor inválido" }

  const quote = await db.quote.findUnique({
    where: { id: quoteId },
    select: { total: true, status: true, payments: { select: { amount: true } } },
  })
  if (!quote) return { success: false, error: "Orçamento não encontrado" }

  const { remaining } = paymentSummary(Number(quote.total), quote.status, quote.payments.map((p) => Number(p.amount)))
  if (parsed.data.amount > remaining + 0.005) {
    return { success: false, error: `O valor é superior ao que falta pagar (${formatCurrency(remaining)}).` }
  }

  await db.quotePayment.create({
    data: {
      quoteId,
      amount: parsed.data.amount,
      method: parsed.data.method || null,
      // Meio-dia, para a data não mudar de dia com o fuso horário.
      ...(parsed.data.paidAt ? { paidAt: new Date(`${parsed.data.paidAt}T12:00:00`) } : {}),
    },
  })
  await syncPaidStatus(quoteId)
  revalidate(quoteId)
  return { success: true, data: undefined }
}

export async function removeQuotePayment(id: string): Promise<ActionResult> {
  await requireAuth()
  const payment = await db.quotePayment.findUnique({ where: { id }, select: { quoteId: true } })
  if (!payment) return { success: false, error: "Pagamento não encontrado" }

  await db.quotePayment.delete({ where: { id } })
  await syncPaidStatus(payment.quoteId)
  revalidate(payment.quoteId)
  return { success: true, data: undefined }
}
