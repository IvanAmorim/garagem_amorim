export const QUOTE_STATUSES = ["DRAFT", "IN_PROGRESS", "COMPLETED", "PAID"] as const
export type QuoteStatusValue = (typeof QUOTE_STATUSES)[number]

// O trabalho está feito quando o orçamento está concluído ou pago.
export function isWorkDone(status: QuoteStatusValue): boolean {
  return status === "COMPLETED" || status === "PAID"
}

export const PAYMENT_METHODS = ["Numerário", "MB Way", "Transferência", "Multibanco", "Cheque"] as const

// Valor pago e em falta. Um orçamento marcado como pago antes de existirem
// pagamentos registados conta como pago na totalidade.
export function paymentSummary(total: number, status: QuoteStatusValue, amounts: number[]) {
  const registered = Math.round(amounts.reduce((sum, amount) => sum + amount, 0) * 100) / 100
  const paid = amounts.length === 0 && status === "PAID" ? total : registered
  const remaining = Math.max(0, Math.round((total - paid) * 100) / 100)
  return { paid, remaining, partial: paid > 0 && remaining > 0 }
}

// Passo seguinte no percurso rascunho → em execução → concluído → pago.
export const NEXT_QUOTE_STEP: Record<QuoteStatusValue, { status: QuoteStatusValue; label: string } | null> = {
  DRAFT: { status: "IN_PROGRESS", label: "Iniciar trabalho" },
  IN_PROGRESS: { status: "COMPLETED", label: "Concluir" },
  COMPLETED: { status: "PAID", label: "Marcar como pago" },
  PAID: null,
}
