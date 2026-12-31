"use client"

import { useEffect, useState } from "react"
import { Check, History, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { getPreviousServices } from "@/app/actions/maintenance"
import { getMaintenanceTypeLabel, pickDefaultService, type PreviousService } from "@/lib/maintenance"
import type { NewPart } from "@/components/pecas/parts-list"
import { formatDate } from "@/lib/utils"

interface PreviousServicePartsProps {
  vehicleId: string
  // Tipo da manutenção atual: decide o serviço anterior mostrado por omissão.
  type?: string | null
  excludeQuoteId?: string | null
  // Peças já na lista, para marcar as que não precisam de ser adicionadas outra vez.
  listed: { description: string }[]
  onAdd: (parts: NewPart[]) => void
  // Começa fechado e só carrega os serviços quando se abre.
  collapsed?: boolean
  disabled?: boolean
}

const partKey = (description: string) => description.trim().toLowerCase()

function serviceLabel(service: PreviousService): string {
  const what = getMaintenanceTypeLabel(service.type) ?? service.description.split("\n")[0]
  return [formatDate(service.date), what.slice(0, 40), service.quoteNumber].filter(Boolean).join(" · ")
}

// Peças faturadas em serviços anteriores do veículo, para passar à lista de compras.
export function PreviousServiceParts({
  vehicleId,
  type,
  excludeQuoteId,
  listed,
  onAdd,
  collapsed,
  disabled,
}: PreviousServicePartsProps) {
  const [open, setOpen] = useState(!collapsed)
  const [services, setServices] = useState<PreviousService[] | null>(null)
  // Escolha feita no dropdown; sem ela vale o serviço por omissão do tipo atual.
  const [chosenQuoteId, setChosenQuoteId] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    let cancelled = false
    getPreviousServices(vehicleId, excludeQuoteId ?? undefined).then((result) => {
      if (!cancelled) setServices(result)
    })
    return () => {
      cancelled = true
    }
  }, [open, vehicleId, excludeQuoteId])

  if (!open) {
    return (
      <Button type="button" variant="ghost" size="sm" className="h-7 pointer-coarse:h-9 px-2 text-xs" onClick={() => setOpen(true)}>
        <History className="h-3.5 w-3.5" />
        Peças de serviços anteriores
      </Button>
    )
  }

  if (!services) return <p className="text-xs text-muted-foreground">A carregar serviços anteriores...</p>
  if (services.length === 0) {
    return <p className="text-xs text-muted-foreground">Este veículo ainda não tem serviços anteriores com material.</p>
  }

  const selected =
    services.find((service) => service.quoteId === chosenQuoteId) ?? pickDefaultService(services, type)
  if (!selected) return null

  const listedKeys = new Set(listed.map((item) => partKey(item.description)))
  const toNewPart = (part: PreviousService["parts"][number]): NewPart => ({
    description: part.description,
    reference: part.reference ?? undefined,
    quantity: part.quantity,
  })
  const missing = selected.parts.filter((part) => !listedKeys.has(partKey(part.description)))

  return (
    <div className="rounded-lg border bg-muted/30 p-3 space-y-2">
      <div className="flex flex-wrap items-center gap-2">
        <label htmlFor={`previous-service-${vehicleId}`} className="text-xs font-medium flex items-center gap-1.5">
          <History className="h-3.5 w-3.5 text-muted-foreground" />
          Serviço anterior
        </label>
        <select
          id={`previous-service-${vehicleId}`}
          className="h-8 flex-1 min-w-0 rounded-md border border-input bg-background px-2 text-xs"
          value={selected.quoteId}
          onChange={(e) => setChosenQuoteId(e.target.value)}
        >
          {services.map((service) => (
            <option key={service.quoteId} value={service.quoteId}>{serviceLabel(service)}</option>
          ))}
        </select>
      </div>

      <ul className="space-y-1">
        {selected.parts.map((part, index) => {
          const added = listedKeys.has(partKey(part.description))
          return (
            <li key={`${selected.quoteId}-${index}`} className="flex items-center gap-2 text-sm">
              <span className={`flex-1 min-w-0 ${added ? "text-muted-foreground" : ""}`}>
                {part.quantity} × {part.description}
                {part.reference && (
                  <span className="ml-2 text-xs text-muted-foreground font-mono">{part.reference}</span>
                )}
              </span>
              <Button
                type="button"
                variant="outline"
                size="sm"
                className="h-7 pointer-coarse:h-9 px-2 text-xs flex-shrink-0"
                disabled={disabled || added}
                onClick={() => onAdd([toNewPart(part)])}
              >
                {added ? <Check className="h-3.5 w-3.5" /> : <Plus className="h-3.5 w-3.5" />}
                {added ? "Na lista" : "Adicionar"}
              </Button>
            </li>
          )
        })}
      </ul>

      {missing.length > 1 && (
        <Button
          type="button"
          variant="ghost"
          size="sm"
          className="h-7 pointer-coarse:h-9 px-2 text-xs"
          disabled={disabled}
          onClick={() => onAdd(missing.map(toNewPart))}
        >
          <Plus className="h-3.5 w-3.5" />
          Adicionar todas ({missing.length})
        </Button>
      )}
    </div>
  )
}
