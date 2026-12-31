"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Banknote, Loader2, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { addQuotePayment, removeQuotePayment } from "@/app/actions/payments"
import { PAYMENT_METHODS, paymentSummary, type QuoteStatusValue } from "@/lib/quote-status"
import { formatCurrency, formatDate } from "@/lib/utils"
import { toast } from "@/hooks/use-toast"
import type { ActionResult } from "@/types"

interface QuotePaymentsProps {
  quoteId: string
  total: number
  status: QuoteStatusValue
  payments: { id: string; amount: number; paidAt: string; method: string | null }[]
}

const today = () => new Date().toLocaleDateString("sv-SE")

export function QuotePayments({ quoteId, total, status, payments }: QuotePaymentsProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const { paid, remaining } = paymentSummary(total, status, payments.map((payment) => payment.amount))
  // Vazio = o valor em falta, que é o caso mais comum.
  const [amount, setAmount] = useState("")
  const [paidAt, setPaidAt] = useState(today)
  const [method, setMethod] = useState("")

  const run = (action: () => Promise<ActionResult>, done: string) => {
    startTransition(async () => {
      const result = await action()
      if (result.success) {
        toast({ title: done })
        setAmount("")
        router.refresh()
      } else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  const register = () => {
    const value = amount.trim() ? Number(amount.replace(",", ".")) : remaining
    if (!(value > 0)) {
      toast({ title: "Indique o valor recebido", variant: "destructive" })
      return
    }
    run(() => addQuotePayment(quoteId, { amount: value, paidAt, method: method || undefined }), "Pagamento registado")
  }

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-3 gap-2 text-center">
        <div className="rounded-lg border p-2">
          <p className="text-xs text-muted-foreground">Total</p>
          <p className="text-sm font-semibold">{formatCurrency(total)}</p>
        </div>
        <div className="rounded-lg border p-2">
          <p className="text-xs text-muted-foreground">Pago</p>
          <p className="text-sm font-semibold text-success">{formatCurrency(paid)}</p>
        </div>
        <div className="rounded-lg border p-2">
          <p className="text-xs text-muted-foreground">Em falta</p>
          <p className={`text-sm font-semibold ${remaining > 0 ? "text-destructive" : ""}`}>{formatCurrency(remaining)}</p>
        </div>
      </div>

      {payments.length > 0 && (
        <ul className="space-y-1">
          {payments.map((payment) => (
            <li key={payment.id} className="flex items-center justify-between gap-2 text-sm">
              <span className="min-w-0 truncate">
                {formatDate(payment.paidAt)}
                {payment.method ? ` · ${payment.method}` : ""}
              </span>
              <span className="flex items-center gap-1 flex-shrink-0">
                <span className="font-medium">{formatCurrency(payment.amount)}</span>
                <Button
                  type="button"
                  variant="ghost"
                  size="icon-sm"
                  className="h-6 w-6 pointer-coarse:h-9 pointer-coarse:w-9 text-muted-foreground"
                  aria-label={`Remover pagamento de ${formatCurrency(payment.amount)}`}
                  disabled={isPending}
                  onClick={() => run(() => removeQuotePayment(payment.id), "Pagamento removido")}
                >
                  <X className="h-3.5 w-3.5" />
                </Button>
              </span>
            </li>
          ))}
        </ul>
      )}

      {remaining > 0 && (
        <div className="flex flex-wrap gap-2">
          <Input
            className="w-28"
            inputMode="decimal"
            aria-label="Valor recebido"
            placeholder={remaining.toFixed(2).replace(".", ",")}
            value={amount}
            onChange={(e) => setAmount(e.target.value)}
            onKeyDown={(e) => e.key === "Enter" && register()}
          />
          <Input
            className="w-36"
            type="date"
            aria-label="Data do pagamento"
            value={paidAt}
            max={today()}
            onChange={(e) => setPaidAt(e.target.value)}
          />
          <select
            aria-label="Forma de pagamento"
            className="h-9 rounded-md border border-input bg-background px-2 text-sm"
            value={method}
            onChange={(e) => setMethod(e.target.value)}
          >
            <option value="">Forma de pagamento</option>
            {PAYMENT_METHODS.map((option) => (
              <option key={option} value={option}>{option}</option>
            ))}
          </select>
          <Button type="button" size="sm" className="h-9" disabled={isPending} onClick={register}>
            {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Banknote className="h-4 w-4" />}
            Registar pagamento
          </Button>
        </div>
      )}
      {remaining > 0 && (
        <p className="text-xs text-muted-foreground">
          Deixe o valor em branco para registar tudo o que falta ({formatCurrency(remaining)}).
        </p>
      )}
    </div>
  )
}
