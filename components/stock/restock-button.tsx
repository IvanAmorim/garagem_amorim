"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, ShoppingCart } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { addStockPurchaseItem } from "@/app/actions/stock-purchase"
import { toast } from "@/hooks/use-toast"

interface RestockButtonProps {
  stockItemId: string
  name: string
  reference?: string | null
  // Quanto falta para chegar ao mínimo: é a quantidade proposta.
  suggested: number
  // Quantidade deste artigo que já está na lista de compras.
  requested: number
}

export function RestockButton({ stockItemId, name, reference, suggested, requested }: RestockButtonProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [quantity, setQuantity] = useState(String(suggested))

  const add = () => {
    const parsed = Number(quantity.replace(",", "."))
    if (!(parsed > 0)) {
      toast({ title: "Indique a quantidade a pedir", variant: "destructive" })
      return
    }
    startTransition(async () => {
      const result = await addStockPurchaseItem({
        description: name,
        reference: reference ?? undefined,
        quantity: parsed,
        stockItemId,
      })
      if (result.success) {
        toast({ title: "Adicionado ao pedido", description: `${parsed} × ${name}` })
        router.refresh()
      } else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  return (
    <div className="mt-2 flex flex-wrap items-center gap-2">
      <Input
        className="h-8 w-16"
        inputMode="decimal"
        aria-label={`Quantidade a pedir de ${name}`}
        value={quantity}
        onChange={(e) => setQuantity(e.target.value)}
        onKeyDown={(e) => e.key === "Enter" && add()}
      />
      <Button type="button" size="sm" variant="outline" className="h-8" disabled={isPending} onClick={add}>
        {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <ShoppingCart className="h-4 w-4" />}
        Adicionar ao pedido
      </Button>
      {requested > 0 && <span className="text-xs text-muted-foreground">{requested} já no pedido</span>}
    </div>
  )
}
