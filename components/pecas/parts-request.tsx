"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { PartsList } from "@/components/pecas/parts-list"
import { PreviousServiceParts } from "@/components/pecas/previous-service-parts"
import {
  addPartsRequestItems,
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
  }[]
}

export function PartsRequest({ maintenanceId, vehicleId, type, quoteId, copyHeader, items }: PartsRequestProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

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
      />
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
