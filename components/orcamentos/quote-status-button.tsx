"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Banknote, CheckCircle, Loader2, Play, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { setQuoteStatus } from "@/app/actions/quotes"
import { NEXT_QUOTE_STEP, type QuoteStatusValue } from "@/lib/quote-status"
import { toast } from "@/hooks/use-toast"

const stepIcon = { IN_PROGRESS: Play, COMPLETED: CheckCircle, PAID: Banknote, DRAFT: RotateCcw }

interface QuoteStatusButtonProps {
  quoteId: string
  status: QuoteStatusValue
  // Mostra "Anular pagamento" num orçamento pago.
  allowUndo?: boolean
}

// Avança o orçamento para o passo seguinte: iniciar, concluir, marcar como pago.
export function QuoteStatusButton({ quoteId, status, allowUndo }: QuoteStatusButtonProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const step =
    NEXT_QUOTE_STEP[status] ??
    (allowUndo ? { status: "COMPLETED" as const, label: "Anular pagamento" } : null)
  if (!step) return null

  const undo = status === "PAID"
  const Icon = isPending ? Loader2 : undo ? RotateCcw : stepIcon[step.status]

  const advance = () => {
    startTransition(async () => {
      const result = await setQuoteStatus(quoteId, step.status)
      if (result.success) {
        toast({ title: undo ? "Pagamento anulado" : step.status === "PAID" ? "Orçamento pago" : "Estado atualizado" })
        router.refresh()
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  return (
    <Button
      size="sm"
      variant={step.status === "PAID" ? "default" : undo ? "ghost" : "outline"}
      className="h-8"
      onClick={advance}
      disabled={isPending}
    >
      <Icon className={`h-4 w-4 ${isPending ? "animate-spin" : ""}`} />
      {step.label}
    </Button>
  )
}
