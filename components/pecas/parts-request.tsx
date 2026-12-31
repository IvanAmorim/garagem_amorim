"use client"

import { useEffect, useState, useTransition } from "react"
import { Loader2, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  Dialog,
  DialogClose,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { useRouter } from "next/navigation"
import { PartsList } from "@/components/pecas/parts-list"
import { SearchSelect } from "@/components/ui/search-select"
import { PreviousServiceParts } from "@/components/pecas/previous-service-parts"
import {
  addPartsRequestItems,
  deletePartsRequest,
  getStockOptions,
  removePartsRequestItem,
  setPartsRequestItemPurchased,
} from "@/app/actions/parts-request"
import type { ActionResult } from "@/types"
import { toast } from "@/hooks/use-toast"

interface PartsRequestProps {
  maintenanceId: string
  // Com o veículo indicado, deixa ir buscar peças a serviços anteriores dele.
  vehicleId?: string
  type?: string | null
  // Orçamento desta manutenção, para não aparecer como serviço anterior.
  quoteId?: string | null
  copyHeader?: string
  items: {
    id: string
    description: string
    reference: string | null
    quantity: number
    purchased: boolean
    fromStock?: boolean
  }[]
}

export function PartsRequest({ maintenanceId, vehicleId, type, quoteId, copyHeader, items }: PartsRequestProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [confirmDelete, setConfirmDelete] = useState(false)
  const [stock, setStock] = useState<Awaited<ReturnType<typeof getStockOptions>>>([])

  useEffect(() => {
    getStockOptions().then(setStock, () => setStock([]))
  }, [])

  const addFromStock = (id: string) => {
    const item = stock.find((option) => option.id === id)
    if (!item) return
    run(() =>
      addPartsRequestItems(maintenanceId, [
        {
          description: item.name,
          reference: item.internalRef ?? item.supplierRef ?? undefined,
          quantity: 1,
          fromStock: true,
        },
      ])
    )
  }

  const run = (action: () => Promise<ActionResult>) => {
    startTransition(async () => {
      const result = await action()
      if (result.success) router.refresh()
      else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  return (
    <div className="space-y-2">
      <PartsList
        items={items.map((item) => ({ ...item, key: item.id }))}
        copyHeader={copyHeader}
        disabled={isPending}
        onAdd={(part) => run(() => addPartsRequestItems(maintenanceId, [part]))}
        onRemove={(id) => run(() => removePartsRequestItem(id))}
        onTogglePurchased={(id, purchased) => run(() => setPartsRequestItemPurchased(id, purchased))}
        actions={
          items.length > 0 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 pointer-coarse:h-9 px-2 text-xs text-destructive hover:bg-destructive/10 hover:text-destructive"
          disabled={isPending}
          onClick={() => setConfirmDelete(true)}
        >
          <Trash2 className="h-3.5 w-3.5" />
          Eliminar pedido
        </Button>
      )
        }
      />
      {stock.length > 0 && (
        <SearchSelect
          value=""
          onChange={addFromStock}
          disabled={isPending}
          placeholder="Adicionar material do stock…"
          searchPlaceholder="Procurar no stock"
          options={stock.map((item) => ({
            value: item.id,
            label: `${item.name} (${item.quantity} em stock)`,
            keywords: [...new Set([item.internalRef, item.supplierRef, item.brand])].filter(Boolean).join(" "),
          }))}
        />
      )}
      <Dialog open={confirmDelete} onOpenChange={setConfirmDelete}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Eliminar pedido de peças</DialogTitle>
            <DialogDescription>
              Remove as {items.length} peça{items.length !== 1 ? "s" : ""} desta lista, incluindo as já
              marcadas como compradas. A manutenção e o orçamento não são alterados.
            </DialogDescription>
          </DialogHeader>
          <DialogFooter>
            <DialogClose asChild>
              <Button variant="outline" disabled={isPending}>Cancelar</Button>
            </DialogClose>
            <Button
              variant="destructive"
              disabled={isPending}
              onClick={() => {
                setConfirmDelete(false)
                run(() => deletePartsRequest(maintenanceId))
              }}
            >
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Trash2 className="h-4 w-4" />}
              Eliminar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>

      {vehicleId && (
        <PreviousServiceParts
          vehicleId={vehicleId}
          type={type}
          excludeQuoteId={quoteId}
          collapsed
          listed={items}
          disabled={isPending}
          onAdd={(parts) => run(() => addPartsRequestItems(maintenanceId, parts))}
        />
      )}
    </div>
  )
}
