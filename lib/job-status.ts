import { db } from "@/lib/db"

import { isWorkDone, type QuoteStatusValue } from "@/lib/quote-status"

// O orçamento e as manutenções ligadas a ele andam juntos: concluir ou pagar o
// orçamento conclui as manutenções; voltar atrás reabre-as.
export async function setQuoteStatusWithMaintenance(quoteId: string, status: QuoteStatusValue) {
  const done = isWorkDone(status)
  await db.$transaction([
    db.quote.update({ where: { id: quoteId }, data: { status } }),
    db.maintenanceRecord.updateMany({
      where: { quoteId, status: done ? "OPEN" : "COMPLETED" },
      data: done
        ? { status: "COMPLETED", completedAt: new Date() }
        : { status: "OPEN", completedAt: null },
    }),
  ])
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
}
