"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Input } from "@/components/ui/input"
import { PartsList } from "@/components/pecas/parts-list"
import { SearchSelect } from "@/components/ui/search-select"
import {
  addStockPurchaseItem,
  receiveStockPurchaseItem,
  removeStockPurchaseItem,
} from "@/app/actions/stock-purchase"
import { toast } from "@/hooks/use-toast"

interface StockPurchaseListProps {
  items: { id: string; description: string; reference: string | null; quantity: number; isNew: boolean }[]
  stock: { id: string; name: string; internalRef: string | null; supplierRef: string | null; brand: string | null; quantity: number }[]
}

export function StockPurchaseList({ items, stock }: StockPurchaseListProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [quantity, setQuantity] = useState("1")

  const run = (action: () => Promise<{ success: boolean; error?: string }>, done?: () => void) => {
    startTransition(async () => {
      const result = await action()
      if (result.success) {
        done?.()
        router.refresh()
      } else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  const addExisting = (id: string) => {
    const item = stock.find((option) => option.id === id)
    if (!item) return
    const parsed = Number(quantity.replace(",", "."))
    run(
      () =>
        addStockPurchaseItem({
          description: item.name,
          reference: item.internalRef ?? item.supplierRef ?? undefined,
          quantity: parsed > 0 ? parsed : 1,
          stockItemId: item.id,
        }),
      () => setQuantity("1")
    )
  }

  const receive = (id: string) => {
    startTransition(async () => {
      const result = await receiveStockPurchaseItem(id)
      if (result.success) {
        toast({ title: "Entrada em stock", description: `${result.data.name}: ficam ${result.data.quantity} em stock.` })
        router.refresh()
      } else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  return (
    <div className="space-y-3">
      {stock.length > 0 && (
        <div className="flex gap-2">
          <Input
            className="w-16"
            inputMode="decimal"
            aria-label="Quantidade do artigo de stock"
            value={quantity}
            onChange={(e) => setQuantity(e.target.value)}
          />
          <div className="flex-1 min-w-0">
            <SearchSelect
              value=""
              onChange={addExisting}
              disabled={isPending}
              placeholder="Repor artigo que já existe em stock…"
              searchPlaceholder="Procurar no stock"
              options={stock.map((item) => ({
                value: item.id,
                label: `${item.name} (${item.quantity} em stock)`,
                keywords: [...new Set([item.internalRef, item.supplierRef, item.brand])].filter(Boolean).join(" "),
              }))}
            />
          </div>
        </div>
      )}
      <PartsList
        items={items.map((item) => ({
          key: item.id,
          description: item.description,
          reference: item.reference,
          quantity: item.quantity,
          fromStock: !item.isNew,
        }))}
        copyHeader="Material para stock"
        disabled={isPending}
        emptyHint="Lista vazia. Escolha um artigo do stock ou escreva material novo e carregue em Enter."
        addPlaceholder="Material novo (ex.: Massa consistente 400g)"
        purchasedLabel="Comprado, dar entrada em stock"
        onAdd={(part) => run(() => addStockPurchaseItem(part))}
        onRemove={(id) => run(() => removeStockPurchaseItem(id))}
        onTogglePurchased={(id) => receive(id)}
      />
      <p className="text-xs text-muted-foreground">
        Ao marcar como comprado, a quantidade entra no stock e a linha sai desta lista. Material novo é criado no stock
        nesse momento.
      </p>
    </div>
  )
}
