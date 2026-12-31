"use client"

import { randomId } from "@/lib/uuid"
import { CustomerPicker } from "@/components/seletores/customer-picker"
import { VehiclePicker } from "@/components/seletores/vehicle-picker"
import { useEffect, useTransition, useState } from "react"
import { PreviousServiceParts } from "@/components/pecas/previous-service-parts"
import { useRouter } from "next/navigation"
import { useForm } from "react-hook-form"
import { zodResolver } from "@hookform/resolvers/zod"
import { Loader2, Save, FileText, Package, CalendarClock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Switch } from "@/components/ui/switch"
import { Checkbox } from "@/components/ui/checkbox"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { maintenanceSchema, type MaintenanceInput } from "@/lib/validations"
import { createMaintenance, updateMaintenance } from "@/app/actions/maintenance"
import { PartsList, type NewPart, type PartsListItem } from "@/components/pecas/parts-list"
import {
  MAINTENANCE_TYPES,
  MAINTENANCE_TYPE_INFO,
  buildDescription,
  defaultNextServiceDate,
  detectComponents,
  preselectedComponents,
  isRecurringService,
  type MaintenanceTypeValue,
} from "@/lib/maintenance"
import { formatUsage, getUsageInfo, type VehicleKind } from "@/lib/vehicle-usage"
import { toast } from "@/hooks/use-toast"

interface InitialData {
  id: string
  customerId: string
  vehicleId: string
  date: Date
  mileage: number | null
  description: string
  laborHours: number | null
  technicianId: string | null
  quoteId: string | null
  notes: string | null
  type: MaintenanceTypeValue | null
  nextServiceDate: Date | null
  nextServiceMileage: number | null
}

const toDateInput = (date: Date) => new Date(date).toISOString().split("T")[0]

interface MaintenanceFormProps {
  customers: { id: string; name: string; phone?: string | null }[]
  vehicles: { id: string; plate: string; brand: string; model: string; customerId: string; mileage: number | null; kind: VehicleKind }[]
  technicians: { id: string; name: string | null }[]
  quotes: { id: string; number: string; customerId: string; vehicleId: string | null }[]
  defaultCustomerId?: string
  defaultVehicleId?: string
  initialData?: InitialData
}

export function MaintenanceForm({
  customers,
  vehicles,
  technicians,
  quotes,
  defaultCustomerId,
  defaultVehicleId,
  initialData,
}: MaintenanceFormProps) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()
  const isEdit = !!initialData

  const [selectedCustomerId, setSelectedCustomerId] = useState(
    initialData?.customerId ?? defaultCustomerId ?? ""
  )
  const [selectedVehicleId, setSelectedVehicleId] = useState(
    initialData?.vehicleId ?? defaultVehicleId ?? ""
  )
  const [createQuote, setCreateQuote] = useState(!isEdit)
  const [linkedQuoteId, setLinkedQuoteId] = useState<string>(
    initialData?.quoteId ?? "none"
  )
  const [selectedType, setSelectedType] = useState<MaintenanceTypeValue | "">(
    initialData?.type ?? ""
  )
  const [components, setComponents] = useState<string[]>(() =>
    detectComponents(initialData?.type ?? "", initialData?.description ?? "")
  )
  const [componentsTouched, setComponentsTouched] = useState(false)
  // Lista de peças da manutenção nova; depois de criada é gerida no servidor.
  const [parts, setParts] = useState<PartsListItem[]>([])
  const [nextEdited, setNextEdited] = useState({
    date: !!initialData?.nextServiceDate,
    mileage: initialData?.nextServiceMileage != null,
  })
  const recurring = isRecurringService(selectedType)

  // Veículos criados aqui mesmo: a página ainda não os conhece.
  const [createdVehicles, setCreatedVehicles] = useState<MaintenanceFormProps["vehicles"]>([])

  // Filter quotes by customer and vehicle (quotes with no vehicle are shown for any vehicle)
  const filteredQuotes = quotes.filter((q) => {
    if (selectedCustomerId && q.customerId !== selectedCustomerId) return false
    if (selectedVehicleId && q.vehicleId && q.vehicleId !== selectedVehicleId) return false
    return true
  })

  const today = new Date().toISOString().split("T")[0]

  const {
    register,
    handleSubmit,
    setValue,
    getValues,
    watch,
    formState: { errors },
  } = useForm<MaintenanceInput>({
    resolver: zodResolver(maintenanceSchema) as never,
    defaultValues: isEdit
      ? {
          customerId: initialData.customerId,
          vehicleId: initialData.vehicleId,
          type: initialData.type ?? undefined,
          date: toDateInput(initialData.date),
          nextServiceDate: initialData.nextServiceDate
            ? toDateInput(initialData.nextServiceDate)
            : "",
          nextServiceMileage: initialData.nextServiceMileage ?? undefined,
          mileage: initialData.mileage ?? undefined,
          description: initialData.description,
          laborHours: initialData.laborHours ?? undefined,
          technicianId: initialData.technicianId ?? undefined,
          quoteId: initialData.quoteId ?? undefined,
          notes: initialData.notes ?? "",
        }
      : {
          customerId: defaultCustomerId ?? "",
          vehicleId: defaultVehicleId ?? "",
          date: today,
        },
  })

  const date = watch("date")
  const mileage = Number(watch("mileage")) || 0
  const selectedVehicle = [...vehicles, ...createdVehicles].find((v) => v.id === selectedVehicleId)
  const lastMileage = selectedVehicle?.mileage ?? null
  const usage = getUsageInfo(selectedVehicle?.kind)
  const serviceInterval = usage.serviceInterval

  // Próxima revisão proposta a partir da data e do contador atual, até ser alterada à mão.
  useEffect(() => {
    if (!recurring) return
    if (!nextEdited.date && date) setValue("nextServiceDate", defaultNextServiceDate(date))
    if (!nextEdited.mileage) {
      setValue("nextServiceMileage", mileage ? mileage + serviceInterval : ("" as never))
    }
  }, [recurring, date, mileage, serviceInterval, nextEdited, setValue])

  const addParts = (added: NewPart[]) =>
    setParts((list) => [...list, ...added.map((part) => ({ ...part, key: randomId() }))])

  // A descrição começa pelo texto gerado a partir das marcações; o que se
  // escrever a seguir mantém-se. Se o início foi alterado à mão, não se mexe.
  const applyComponents = (type: MaintenanceTypeValue, selected: string[]) => {
    const previous = buildDescription(selectedType, components)
    const current = getValues("description") ?? ""
    if (current.startsWith(previous)) {
      const typed = current.slice(previous.length).trim()
      setValue("description", [buildDescription(type, selected), typed].filter(Boolean).join(" "), {
        shouldValidate: !!errors.description,
      })
    }
    setComponents(selected)
  }

  const selectType = (type: MaintenanceTypeValue) => {
    applyComponents(type, preselectedComponents(type))
    setValue("type", type)
    setSelectedType(type)
  }

  const toggleComponent = (text: string) => {
    if (!selectedType) return
    setComponentsTouched(true)
    applyComponents(
      selectedType,
      components.includes(text) ? components.filter((c) => c !== text) : [...components, text]
    )
  }

  const typeComponents = selectedType ? MAINTENANCE_TYPE_INFO[selectedType].components : []
  const generatedDescription = buildDescription(selectedType, components)
  const descriptionDetached =
    componentsTouched && !!generatedDescription && !(watch("description") ?? "").startsWith(generatedDescription)

  const onSubmit = (data: MaintenanceInput) => {
    startTransition(async () => {
      const resolvedQuoteId = linkedQuoteId !== "none" ? linkedQuoteId : undefined

      if (isEdit) {
        const result = await updateMaintenance(initialData.id, {
          ...data,
          quoteId: resolvedQuoteId,
        })
        if (result.success) {
          toast({ title: "Manutenção atualizada" })
          router.push(`/manutencoes/${initialData.id}`)
          router.refresh()
        } else {
          toast({ title: "Erro", description: result.error, variant: "destructive" })
        }
      } else {
        const result = await createMaintenance({
          ...data,
          createQuote,
          parts: parts.map(({ description, reference, quantity }) => ({
            description,
            reference: reference ?? undefined,
            quantity,
          })),
          quoteId: createQuote ? undefined : resolvedQuoteId,
        })
        if (result.success) {
          toast({ title: "Manutenção registada", description: "A abrir a folha de serviço..." })
          router.push(`/manutencoes/${result.data.id}`)
        } else {
          toast({ title: "Erro", description: result.error, variant: "destructive" })
        }
      }
    })
  }

  return (
    <form onSubmit={handleSubmit(onSubmit)} className="space-y-4">
      <Card>
        <CardHeader><CardTitle className="text-base">Detalhes da Manutenção</CardTitle></CardHeader>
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
                  setSelectedVehicleId("")
                  setLinkedQuoteId("none")
                }}
              />
              {errors.customerId && <p className="text-xs text-destructive">{errors.customerId.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Veículo *</Label>
              <VehiclePicker
                vehicles={vehicles}
                customerId={selectedCustomerId}
                value={selectedVehicleId}
                onCreated={(vehicle) => setCreatedVehicles((list) => [...list, { mileage: null, kind: "ROAD", ...vehicle }])}
                onChange={(v) => {
                  setValue("vehicleId", v, { shouldValidate: true })
                  setSelectedVehicleId(v)
                  setLinkedQuoteId("none")
                }}
              />
              {errors.vehicleId && <p className="text-xs text-destructive">{errors.vehicleId.message}</p>}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label>Tipo de Manutenção</Label>
              <Select
                defaultValue={initialData?.type ?? ""}
                onValueChange={(v) => selectType(v as MaintenanceTypeValue)}
              >
                <SelectTrigger><SelectValue placeholder="Selecionar tipo" /></SelectTrigger>
                <SelectContent>
                  {MAINTENANCE_TYPES.map((t) => (
                    <SelectItem key={t} value={t}>{MAINTENANCE_TYPE_INFO[t].label}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="date">Data *</Label>
              <Input id="date" type="date" {...register("date")} />
              {errors.date && <p className="text-xs text-destructive">{errors.date.message}</p>}
            </div>

            <div className="space-y-2">
              <Label htmlFor="mileage">{usage.currentLabel}</Label>
              <Input id="mileage" type="number" min="0" placeholder={usage.unit} {...register("mileage")} />
              <p className="text-xs text-muted-foreground">
                {lastMileage != null ? `Último registo: ${formatUsage(lastMileage, selectedVehicle?.kind)}. ` : ""}
                Pode ficar para a folha de serviço.
              </p>
              {errors.mileage && <p className="text-xs text-destructive">{errors.mileage.message}</p>}
            </div>

            <div className="space-y-2">
              <Label>Técnico Responsável</Label>
              <Select
                defaultValue={initialData?.technicianId ?? ""}
                onValueChange={(v) => setValue("technicianId", v)}
              >
                <SelectTrigger><SelectValue placeholder="Selecionar técnico" /></SelectTrigger>
                <SelectContent>
                  {technicians.map((t) => (
                    <SelectItem key={t.id} value={t.id}>{t.name}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
            </div>

            <div className="space-y-2">
              <Label htmlFor="laborHours">Horas de Mão de Obra</Label>
              <Input id="laborHours" type="number" step="0.5" min="0" {...register("laborHours")} />
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="description">Descrição do Serviço *</Label>
              {typeComponents.length > 0 && (
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-x-4 gap-y-2 rounded-md border p-3">
                  {typeComponents.map(({ text }) => (
                    <label key={text} className="flex items-start gap-2 text-sm cursor-pointer">
                      <Checkbox
                        checked={components.includes(text)}
                        onCheckedChange={() => toggleComponent(text)}
                        className="mt-0.5"
                      />
                      <span className="first-letter:uppercase">{text}</span>
                    </label>
                  ))}
                </div>
              )}
              <Textarea
                id="description"
                rows={4}
                placeholder="Descreva o trabalho realizado, peças substituídas, etc."
                {...register("description")}
              />
              {descriptionDetached && (
                <p className="text-xs text-muted-foreground">
                  A descrição foi alterada à mão e já não acompanha as marcações.{" "}
                  <button
                    type="button"
                    className="text-primary hover:underline"
                    onClick={() => setValue("description", generatedDescription, { shouldValidate: true })}
                  >
                    Reescrever a partir das marcações
                  </button>
                </p>
              )}
              {errors.description && <p className="text-xs text-destructive">{errors.description.message}</p>}
            </div>

            <div className="space-y-2 sm:col-span-2">
              <Label htmlFor="notes">Observações Internas</Label>
              <Textarea id="notes" rows={2} {...register("notes")} />
            </div>
          </div>
        </CardContent>
      </Card>

      {recurring && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <CalendarClock className="h-4 w-4 text-muted-foreground" />
              Próxima Revisão
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Proposta: 1 ano e {formatUsage(serviceInterval, selectedVehicle?.kind)} depois desta. Confirme ou altere.
            </p>
          </CardHeader>
          <CardContent>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
              <div className="space-y-2">
                <Label htmlFor="nextServiceDate">Data</Label>
                <Input
                  id="nextServiceDate"
                  type="date"
                  {...register("nextServiceDate", {
                    onChange: () => setNextEdited((edited) => ({ ...edited, date: true })),
                  })}
                />
                {errors.nextServiceDate && (
                  <p className="text-xs text-destructive">{errors.nextServiceDate.message}</p>
                )}
              </div>
              <div className="space-y-2">
                <Label htmlFor="nextServiceMileage">{usage.label}</Label>
                <Input
                  id="nextServiceMileage"
                  type="number"
                  min="0"
                  placeholder="65000"
                  {...register("nextServiceMileage", {
                    onChange: () => setNextEdited((edited) => ({ ...edited, mileage: true })),
                  })}
                />
                {errors.nextServiceMileage && (
                  <p className="text-xs text-destructive">{errors.nextServiceMileage.message}</p>
                )}
              </div>
            </div>
          </CardContent>
        </Card>
      )}

      {!isEdit && (
        <Card>
          <CardHeader>
            <CardTitle className="text-base flex items-center gap-2">
              <Package className="h-4 w-4 text-muted-foreground" />
              Pedido de Peças
            </CardTitle>
            <p className="text-xs text-muted-foreground">
              Lista de peças a comprar para este serviço. É independente do orçamento.
            </p>
          </CardHeader>
          <CardContent className="space-y-4">
            <PartsList
              items={parts}
              onAdd={(part) => addParts([part])}
              onRemove={(key) => setParts((list) => list.filter((item) => item.key !== key))}
            />
            {selectedVehicleId && (
              <PreviousServiceParts
                key={selectedVehicleId}
                vehicleId={selectedVehicleId}
                type={selectedType || null}
                listed={parts}
                onAdd={addParts}
              />
            )}
          </CardContent>
        </Card>
      )}

      {/* Quote linkage */}
      {isEdit ? (
        <Card>
          <CardContent className="pt-4">
            <div className="space-y-2">
              <Label className="flex items-center gap-2">
                <FileText className="h-4 w-4 text-muted-foreground" />
                Orçamento Associado
              </Label>
              <Select
                value={linkedQuoteId}
                onValueChange={setLinkedQuoteId}
              >
                <SelectTrigger><SelectValue placeholder="Sem orçamento" /></SelectTrigger>
                <SelectContent>
                  <SelectItem value="none">Sem orçamento</SelectItem>
                  {filteredQuotes.map((q) => (
                    <SelectItem key={q.id} value={q.id}>{q.number}</SelectItem>
                  ))}
                </SelectContent>
              </Select>
              {selectedCustomerId && filteredQuotes.length === 0 && (
                <p className="text-xs text-muted-foreground">
                  Sem orçamentos em aberto para este cliente{selectedVehicleId ? "/veículo" : ""}
                </p>
              )}
            </div>
          </CardContent>
        </Card>
      ) : (
        <Card className={createQuote ? "border-primary/40 bg-primary/5" : ""}>
          <CardContent className="pt-4 space-y-4">
            <div className="flex items-center justify-between">
              <div className="flex items-center gap-3">
                <FileText className={`h-5 w-5 ${createQuote ? "text-primary" : "text-muted-foreground"}`} />
                <div>
                  <p className="text-sm font-medium">Criar orçamento automaticamente</p>
                  <p className="text-xs text-muted-foreground">
                    É no orçamento que ficam o material, a mão de obra e as faturas deste serviço
                  </p>
                </div>
              </div>
              <Switch
                checked={createQuote}
                onCheckedChange={(v) => {
                  setCreateQuote(v)
                  if (v) setLinkedQuoteId("none")
                }}
              />
            </div>

            {!createQuote && (
              <div className="space-y-2 pt-1 border-t">
                <Label className="text-sm flex items-center gap-1.5">
                  <FileText className="h-3.5 w-3.5 text-muted-foreground" />
                  Associar a orçamento existente
                  <span className="text-muted-foreground font-normal">(opcional)</span>
                </Label>
                <Select value={linkedQuoteId} onValueChange={setLinkedQuoteId}>
                  <SelectTrigger>
                    <SelectValue placeholder="Sem orçamento" />
                  </SelectTrigger>
                  <SelectContent>
                    <SelectItem value="none">Sem orçamento</SelectItem>
                    {filteredQuotes.map((q) => (
                      <SelectItem key={q.id} value={q.id}>{q.number}</SelectItem>
                    ))}
                  </SelectContent>
                </Select>
                {!selectedCustomerId && (
                  <p className="text-xs text-muted-foreground">
                    Selecione um cliente para filtrar os orçamentos disponíveis
                  </p>
                )}
                {selectedCustomerId && filteredQuotes.length === 0 && (
                  <p className="text-xs text-muted-foreground">
                    Sem orçamentos em aberto (rascunho ou em execução) para este cliente{selectedVehicleId ? "/veículo" : ""}
                  </p>
                )}
              </div>
            )}
          </CardContent>
        </Card>
      )}

      <div className="flex gap-3 justify-end">
        <Button type="button" variant="outline" onClick={() => router.back()}>Cancelar</Button>
        <Button type="submit" disabled={isPending}>
          {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Save className="h-4 w-4" />}
          {isEdit ? "Guardar Alterações" : createQuote ? "Registar e Criar Orçamento" : "Registar Manutenção"}
        </Button>
      </div>
    </form>
  )
}
