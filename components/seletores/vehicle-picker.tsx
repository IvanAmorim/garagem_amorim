"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchSelect } from "@/components/ui/search-select"
import { toast } from "@/hooks/use-toast"
import { createVehicle } from "@/app/actions/vehicles"
import { VEHICLE_KINDS, getUsageInfo, type VehicleKind } from "@/lib/vehicle-usage"

export interface VehicleOption {
  id: string
  plate: string
  brand: string
  model: string
  customerId: string
  mileage?: number | null
  kind?: VehicleKind
}

interface VehiclePickerProps {
  vehicles: VehicleOption[]
  // O veículo novo fica deste cliente; sem cliente escolhido não se pode criar.
  customerId: string
  value: string
  onChange: (vehicleId: string) => void
  // Para o formulário passar a conhecer o veículo acabado de criar.
  onCreated?: (vehicle: VehicleOption) => void
  placeholder?: string
  id?: string
}

interface Draft {
  plate: string
  brand: string
  model: string
  kind: VehicleKind
  mileage: string
}

export function VehiclePicker({
  vehicles,
  customerId,
  value,
  onChange,
  onCreated,
  placeholder = "Selecionar veículo",
  id,
}: VehiclePickerProps) {
  const [created, setCreated] = useState<VehicleOption[]>([])
  const [draft, setDraft] = useState<Draft | null>(null)
  const [isPending, startTransition] = useTransition()

  const all = [...created.filter((v) => !vehicles.some((known) => known.id === v.id)), ...vehicles].filter(
    (v) => !customerId || v.customerId === customerId
  )
  const valid = draft && draft.plate.trim() && draft.brand.trim() && draft.model.trim()

  const save = () => {
    if (!draft || !valid) return
    startTransition(async () => {
      const mileage = draft.mileage.trim() === "" ? undefined : Number(draft.mileage)
      const result = await createVehicle({
        plate: draft.plate.trim(),
        brand: draft.brand.trim(),
        model: draft.model.trim(),
        kind: draft.kind,
        mileage,
        fuelType: "DIESEL",
        customerId,
      })
      if (!result.success) {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
        return
      }
      const vehicle: VehicleOption = {
        id: result.data.id,
        plate: draft.plate.trim().toUpperCase(),
        brand: draft.brand.trim(),
        model: draft.model.trim(),
        customerId,
        mileage: mileage ?? null,
        kind: draft.kind,
      }
      setCreated((list) => [vehicle, ...list])
      onCreated?.(vehicle)
      onChange(vehicle.id)
      setDraft(null)
    })
  }

  const saveOnEnter = (event: React.KeyboardEvent) => {
    if (event.key !== "Enter") return
    event.preventDefault()
    save()
  }

  return (
    <>
      <SearchSelect
        id={id}
        options={all.map((v) => ({ value: v.id, label: `${v.plate} - ${v.brand} ${v.model}` }))}
        value={value}
        onChange={onChange}
        placeholder={customerId ? placeholder : "Escolha primeiro o cliente"}
        searchPlaceholder="Procurar por matrícula, marca ou modelo…"
        createLabel="Adicionar novo veículo"
        disabled={!customerId}
        onCreate={(typed) => setDraft({ plate: typed.toUpperCase(), brand: "", model: "", kind: "ROAD", mileage: "" })}
      />
      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo veículo</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-3" onKeyDown={saveOnEnter}>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="quick-vehicle-plate">Matrícula *</Label>
                  <Input
                    id="quick-vehicle-plate"
                    autoFocus
                    className="uppercase"
                    value={draft.plate}
                    onChange={(e) => setDraft({ ...draft, plate: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-vehicle-kind">Tipo</Label>
                  <Select value={draft.kind} onValueChange={(kind) => setDraft({ ...draft, kind: kind as VehicleKind })}>
                    <SelectTrigger id="quick-vehicle-kind">
                      <SelectValue />
                    </SelectTrigger>
                    <SelectContent>
                      {VEHICLE_KINDS.map((kind) => (
                        <SelectItem key={kind} value={kind}>{getUsageInfo(kind).kindLabel}</SelectItem>
                      ))}
                    </SelectContent>
                  </Select>
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-vehicle-brand">Marca *</Label>
                  <Input
                    id="quick-vehicle-brand"
                    value={draft.brand}
                    onChange={(e) => setDraft({ ...draft, brand: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-vehicle-model">Modelo *</Label>
                  <Input
                    id="quick-vehicle-model"
                    value={draft.model}
                    onChange={(e) => setDraft({ ...draft, model: e.target.value })}
                  />
                </div>
                <div className="space-y-2 col-span-2">
                  <Label htmlFor="quick-vehicle-mileage">{getUsageInfo(draft.kind).label}</Label>
                  <Input
                    id="quick-vehicle-mileage"
                    type="number"
                    min="0"
                    placeholder={getUsageInfo(draft.kind).unit}
                    value={draft.mileage}
                    onChange={(e) => setDraft({ ...draft, mileage: e.target.value })}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Combustível, ano e restantes dados podem ser completados depois na ficha do veículo.</p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button type="button" onClick={save} disabled={isPending || !valid}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Criar veículo
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
