"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { History } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PartsList, type NewPart } from "@/components/pecas/parts-list"
import {
  addPartsRequestItems,
  removePartsRequestItem,
  setPartsRequestItemPurchased,
} from "@/app/actions/parts-request"
import { getPartsSuggestion } from "@/app/actions/maintenance"
import type { ActionResult } from "@/types"
import { toast } from "@/hooks/use-toast"

interface PartsRequestProps {
  maintenanceId: string
  // Com o veículo indicado, oferece as peças da última revisão.
  suggestFromVehicleId?: string
  copyHeader?: string
  items: {
    id: string
    description: string
    reference: string | null
    quantity: number
    purchased: boolean
  }[]
}

export function PartsRequest({ maintenanceId, suggestFromVehicleId, copyHeader, items }: PartsRequestProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const run = (action: () => Promise<ActionResult>) => {
    startTransition(async () => {
      const result = await action()
      if (result.success) router.refresh()
      else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  const suggest = (vehicleId: string) => {
    startTransition(async () => {
      const suggestion = await getPartsSuggestion(vehicleId)
      const existing = new Set(items.map((item) => item.description.toLowerCase()))
      const parts: NewPart[] = (suggestion?.parts ?? [])
        .filter((part) => !existing.has(part.description.toLowerCase()))
        .map((part) => ({ ...part, reference: part.reference ?? undefined }))
      if (parts.length === 0) {
        toast({ title: suggestion ? "As peças da última revisão já estão na lista" : "Sem revisão anterior para este veículo" })
        return
      }
      const result = await addPartsRequestItems(maintenanceId, parts)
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
      {suggestFromVehicleId && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 px-2 text-xs"
          disabled={isPending}
          onClick={() => suggest(suggestFromVehicleId)}
        >
          <History className="h-3.5 w-3.5" />
          Sugerir peças da última revisão
        </Button>
      )}
    </div>
  )
}
