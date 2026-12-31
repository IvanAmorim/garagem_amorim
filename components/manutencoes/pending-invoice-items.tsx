"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import Link from "next/link"
import { Check, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { assignInvoiceItems } from "@/app/actions/ocr"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/utils"

interface PendingInvoiceItemsProps {
  maintenanceId: string
  quoteId: string
  customerId: string
  vehicleId: string
  items: { id: string; description: string; reference: string | null; quantity: number; total: number; needsReview: boolean }[]
}

// Artigos lidos das faturas enviadas nesta folha e ainda não passados para o material.
export function PendingInvoiceItems({ maintenanceId, quoteId, customerId, vehicleId, items }: PendingInvoiceItemsProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  if (items.length === 0) return null

  const addAll = () => {
    startTransition(async () => {
      const result = await assignInvoiceItems({
        items: items.map((item) => ({ id: item.id, customerDiscountApplied: false })),
        customerId,
        vehicleId,
        quoteId,
        maintenanceRecordId: maintenanceId,
      })
      if (result.success) {
        toast({ title: "Material adicionado", description: `${items.length} artigo(s) da fatura` })
        router.refresh()
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  return (
    <div className="rounded-lg border border-warning/40 bg-warning/5 p-3 space-y-2">
      <p className="text-sm font-medium">Artigos da fatura por confirmar ({items.length})</p>
      <ul className="space-y-0.5">
        {items.map((item) => (
          <li key={item.id} className="flex justify-between gap-2 text-xs text-muted-foreground">
            <span className="min-w-0 truncate">
              {item.quantity} × {item.description}
              {item.needsReview ? " · a rever" : ""}
            </span>
            <span className="flex-shrink-0">{formatCurrency(item.total)}</span>
          </li>
        ))}
      </ul>
      <div className="flex flex-wrap items-center gap-3">
        <Button size="sm" onClick={addAll} disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Check className="h-4 w-4" />}
          Adicionar todos ao material
        </Button>
        <Link href={`/pecas-por-atribuir?quoteId=${quoteId}`} className="text-xs text-primary hover:underline">
          Rever ou corrigir antes
        </Link>
      </div>
    </div>
  )
}
