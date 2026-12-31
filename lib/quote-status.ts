export const QUOTE_STATUSES = ["DRAFT", "IN_PROGRESS", "COMPLETED", "PAID"] as const
export type QuoteStatusValue = (typeof QUOTE_STATUSES)[number]

// O trabalho está feito quando o orçamento está concluído ou pago.
export function isWorkDone(status: QuoteStatusValue): boolean {
  return status === "COMPLETED" || status === "PAID"
}

// Passo seguinte no percurso rascunho → em execução → concluído → pago.
export const NEXT_QUOTE_STEP: Record<QuoteStatusValue, { status: QuoteStatusValue; label: string } | null> = {
  DRAFT: { status: "IN_PROGRESS", label: "Iniciar trabalho" },
  IN_PROGRESS: { status: "COMPLETED", label: "Concluir" },
  COMPLETED: { status: "PAID", label: "Marcar como pago" },
  PAID: null,
}
