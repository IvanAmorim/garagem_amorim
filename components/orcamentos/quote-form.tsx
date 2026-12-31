"use client"

import { CustomerPicker } from "@/components/seletores/customer-picker"
import { VehiclePicker } from "@/components/seletores/vehicle-picker"
import { useState, useTransition } from "react"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Save, Plus, Trash2, Wrench, Package, Scan } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { Separator } from "@/components/ui/separator"
import { quoteSchema, type QuoteInput } from "@/lib/validations"
import { createQuote } from "@/app/actions/quotes"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/utils"

interface QuoteFormProps {
  customers: { id: string; name: string; phone?: string | null }[]
  vehicles: { id: string; plate: string; brand: string; model: string; customerId: string }[]
  defaultCustomerId?: string
  defaultVehicleId?: string
  defaultLaborRate?: number
  defaultTaxRate?: number
}

export function QuoteForm({
  customers,
  vehicles,
  defaultCustomerId,
  defaultVehicleId,
  defaultLaborRate = 50,
  defaultTaxRate = 23,
}: QuoteFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const [selectedCustomerId, setSelectedCustomerId] = useState(defaultCustomerId ?? "")


  const {
    register,
    handleSubmit,
    setValue,
    watch,
    formState: { errors },
  } = useForm<QuoteInput>({
    resolver: zodResolver(quoteSchema) as never,
    defaultValues: {
      customerId: defaultCustomerId ?? "",
      vehicleId: defaultVehicleId ?? "",
      status: "DRAFT",
      taxRate: defaultTaxRate,
      discount: 0,
      laborHourRate: defaultLaborRate,
    },
  })

  const onSubmit = (data: QuoteInput) => {
    startTransition(async () => {
      const result = await createQuote(data)
      if (result.success && "data" in result && result.data) {
        toast({ title: "Orçamento criado" })
        router.push(`/orcamentos/${result.data.id}`)
      } else if (!result.success) {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Informações Gerais</CardTitle></CardHeader>
        <CardContent className="space-y-4">
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
            <div className="space-y-2">
              <Label>Cliente *</Label>
              <CustomerPicker
                customers={customers}
                value={selectedCustomerId}
                onChange={(v) => {
                  setValue("customerId", v, { shouldValidate: true })
                  setSelectedCustomerId(v)
                  setValue("vehicleId", "")
                }}
              />
              {errors.customerId && <p className="text-xs text-destructive">{errors.customerId.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Veículo</Label>
              <VehiclePicker
                vehicles={vehicles}
                customerId={selectedCustomerId}
                value={watch("vehicleId") ?? ""}
                placeholder="Selecionar veículo (opcional)"
                onChange={(v) => setValue("vehicleId", v)}
              />
            </div>

            <div className="space-y-2">
              <Label>Estado</Label>
              <Select defaultValue="DRAFT" onValueChange={(v) => setValue("status", v as QuoteInput["status"])}>
                <SelectTrigger>
                  <SelectValue />
                </SelectTrigger>
                <SelectContent>
                  <SelectItem value="DRAFT">Rascunho</SelectItem>
                  <SelectItem value="SENT">Enviado</SelectItem>
                  <SelectItem value="APPROVED">Aprovado</SelectItem>
                  <SelectItem value="REJECTED">Recusado</SelectItem>
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="validUntil">Válido até</Label>
              <Input id="validUntil" type="date" {...register("validUntil")} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="taxRate">IVA (%)</Label>
              <Input id="taxRate" type="number" step="0.1" {...register("taxRate")} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="laborHourRate">Valor/Hora (€)</Label>
              <Input id="laborHourRate" type="number" step="0.01" {...register("laborHourRate")} />
            </div>

            <div className="space-y-2">
              <Label htmlFor="discount">Desconto (€)</Label>
              <Input id="discount" type="number" step="0.01" min="0" {...register("discount")} />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="notes">Observações</Label>
              <Textarea id="notes" rows={2} {...register("notes")} />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="terms">Condições Comerciais</Label>
              <Textarea id="terms" rows={2} {...register("terms")} />
            </div>
          </div>
        </CardContent>
      </Card>

      <div className="flex gap-3 justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          Criar Orçamento
        </Button>
      </div>
    </form>
  )
}
