"use client"

import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { Check, Gauge, Pencil, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { updateMaintenanceMileage } from "@/app/actions/maintenance"
import { formatUsage, getUsageInfo, type VehicleKind } from "@/lib/vehicle-usage"
import { toast } from "@/hooks/use-toast"

interface ServiceMileageProps {
  maintenanceId: string
  mileage: number | null
  kind: VehicleKind | null
}

// Contador do veículo na folha de serviço: pode ser lido só quando o carro chega.
export function ServiceMileage({ maintenanceId, mileage, kind }: ServiceMileageProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [editing, setEditing] = useState(false)
  const [value, setValue] = useState("")
  const usage = getUsageInfo(kind)

  const open = () => {
    setValue(mileage ? String(mileage) : "")
    setEditing(true)
  }

  const save = () => {
    const parsed = Number(value)
    if (!value.trim() || !Number.isInteger(parsed) || parsed <= 0) {
      toast({ title: "Valor inválido", variant: "destructive" })
      return
    }
    startTransition(async () => {
      const result = await updateMaintenanceMileage(maintenanceId, parsed)
      if (result.success) {
        setEditing(false)
        router.refresh()
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  if (editing) {
    return (
      <form
        className="flex items-center gap-1"
        onSubmit={(e) => {
          e.preventDefault()
          save()
        }}
      >
        <Gauge className="h-3 w-3" />
        <Input
          type="number"
          inputMode="numeric"
          min="1"
          autoFocus
          value={value}
          onChange={(e) => setValue(e.target.value)}
          placeholder={usage.unit}
          aria-label={usage.currentLabel}
          className="h-7 w-28 text-xs"
        />
        <Button type="submit" variant="ghost" size="icon-sm" disabled={isPending} title="Guardar">
          <Check className="h-3.5 w-3.5" />
        </Button>
        <Button type="button" variant="ghost" size="icon-sm" onClick={() => setEditing(false)} title="Cancelar">
          <X className="h-3.5 w-3.5" />
        </Button>
      </form>
    )
  }

  return (
    <button type="button" onClick={open} className="flex items-center gap-1 hover:text-primary">
      <Gauge className="h-3 w-3" />
      {mileage ? (
        <>
          {formatUsage(mileage, kind)}
          <Pencil className="h-3 w-3" />
        </>
      ) : (
        <span className="underline underline-offset-2">{`Indicar ${usage.label.toLowerCase()}`}</span>
      )}
    </button>
  )
}
