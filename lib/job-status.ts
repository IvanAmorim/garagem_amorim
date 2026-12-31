import { db } from "@/lib/db"

import { isWorkDone, paymentSummary, type QuoteStatusValue } from "@/lib/quote-status"

// O orçamento e as manutenções ligadas a ele andam juntos: concluir ou pagar o
// orçamento conclui as manutenções; voltar atrás reabre-as.
async function loadPaymentState(quoteId: string) {
  const quote = await db.quote.findUnique({
    where: { id: quoteId },
    select: { status: true, total: true, payments: { select: { id: true, amount: true }, orderBy: { createdAt: "desc" } } },
  })
  if (!quote) return null
  const summary = paymentSummary(Number(quote.total), quote.status, quote.payments.map((p) => Number(p.amount)))
  return { ...quote, ...summary }
}

// "Pago" acompanha os pagamentos registados: um orçamento concluído fica pago quando
// o valor em falta chega a zero e deixa de o estar quando volta a faltar valor.
export async function syncPaidStatus(quoteId: string) {
  const quote = await loadPaymentState(quoteId)
  if (!quote) return
  const settled = quote.remaining === 0 && quote.paid > 0
  if (quote.status === "COMPLETED" && settled) {
    await db.quote.update({ where: { id: quoteId }, data: { status: "PAID" } })
  } else if (quote.status === "PAID" && quote.payments.length > 0 && !settled) {
    await db.quote.update({ where: { id: quoteId }, data: { status: "COMPLETED" } })
  }
}

export async function setQuoteStatusWithMaintenance(quoteId: string, status: QuoteStatusValue) {
  const done = isWorkDone(status)
  const before = await loadPaymentState(quoteId)
  const becomesPaid = status === "PAID" && before?.status !== "PAID"
  const leavesPaid = status !== "PAID" && before?.status === "PAID"
  await db.$transaction([
    // Marcar como pago regista o valor em falta; anular o pagamento retira o último registado.
    ...(becomesPaid && before && before.remaining > 0
      ? [db.quotePayment.create({ data: { quoteId, amount: before.remaining } })]
      : []),
    ...(leavesPaid && before && before.payments.length > 0
      ? [db.quotePayment.delete({ where: { id: before.payments[0].id } })]
      : []),
    db.quote.update({ where: { id: quoteId }, data: { status } }),
    db.maintenanceRecord.updateMany({
      where: { quoteId, status: done ? "OPEN" : "COMPLETED" },
      data: done
        ? { status: "COMPLETED", completedAt: new Date() }
        : { status: "OPEN", completedAt: null },
    }),
  ])
  // Um trabalho já pago por inteiro em adiantamentos fica pago ao ser concluído.
  if (status === "COMPLETED") await syncPaidStatus(quoteId)
}

// Concluir a manutenção conclui o orçamento; reabri-la devolve-o a "em execução".
// Um orçamento já pago mantém-se pago.
export async function setMaintenanceCompletedWithQuote(
  record: { id: string; quoteId: string | null },
  completed: boolean
) {
  await db.$transaction([
    db.maintenanceRecord.update({
      where: { id: record.id },
      data: completed
        ? { status: "COMPLETED", completedAt: new Date() }
        : { status: "OPEN", completedAt: null },
    }),
    ...(record.quoteId
      ? [
          db.quote.updateMany({
            where: {
              id: record.quoteId,
              status: completed ? { in: ["DRAFT", "IN_PROGRESS"] } : "COMPLETED",
            },
            data: { status: completed ? "COMPLETED" : "IN_PROGRESS" },
          }),
        ]
      : []),
  ])
  if (record.quoteId && completed) await syncPaidStatus(record.quoteId)
}
