"use client"

import { useState, useTransition } from "react"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { SearchSelect } from "@/components/ui/search-select"
import { toast } from "@/hooks/use-toast"
import { createCustomer } from "@/app/actions/customers"

export interface CustomerOption {
  id: string
  name: string
  phone?: string | null
}

interface CustomerPickerProps {
  customers: CustomerOption[]
  value: string
  onChange: (customerId: string) => void
  id?: string
}

// Escolher o cliente a escrever, ou criá-lo ali mesmo sem sair do registo em curso.
export function CustomerPicker({ customers, value, onChange, id }: CustomerPickerProps) {
  const [created, setCreated] = useState<CustomerOption[]>([])
  const [draft, setDraft] = useState<{ name: string; phone: string; nif: string } | null>(null)
  const [isPending, startTransition] = useTransition()

  const all = [...created.filter((c) => !customers.some((known) => known.id === c.id)), ...customers]

  const save = () => {
    if (!draft) return
    startTransition(async () => {
      const result = await createCustomer({ name: draft.name.trim(), phone: draft.phone.trim(), nif: draft.nif.trim(), status: "ACTIVE" })
      if (!result.success) {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
        return
      }
      setCreated((list) => [{ id: result.data.id, name: draft.name.trim(), phone: draft.phone.trim() }, ...list])
      onChange(result.data.id)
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
        options={all.map((c) => ({ value: c.id, label: c.name, keywords: c.phone ?? undefined }))}
        value={value}
        onChange={onChange}
        placeholder="Selecionar cliente"
        searchPlaceholder="Procurar por nome ou telefone…"
        createLabel="Adicionar novo cliente"
        onCreate={(typed) => setDraft({ name: typed, phone: "", nif: "" })}
      />
      <Dialog open={draft !== null} onOpenChange={(open) => !open && setDraft(null)}>
        <DialogContent>
          <DialogHeader>
            <DialogTitle>Novo cliente</DialogTitle>
          </DialogHeader>
          {draft && (
            <div className="space-y-3" onKeyDown={saveOnEnter}>
              <div className="space-y-2">
                <Label htmlFor="quick-customer-name">Nome *</Label>
                <Input
                  id="quick-customer-name"
                  autoFocus
                  value={draft.name}
                  onChange={(e) => setDraft({ ...draft, name: e.target.value })}
                />
              </div>
              <div className="grid grid-cols-2 gap-3">
                <div className="space-y-2">
                  <Label htmlFor="quick-customer-phone">Telefone</Label>
                  <Input
                    id="quick-customer-phone"
                    inputMode="tel"
                    value={draft.phone}
                    onChange={(e) => setDraft({ ...draft, phone: e.target.value })}
                  />
                </div>
                <div className="space-y-2">
                  <Label htmlFor="quick-customer-nif">NIF</Label>
                  <Input
                    id="quick-customer-nif"
                    inputMode="numeric"
                    value={draft.nif}
                    onChange={(e) => setDraft({ ...draft, nif: e.target.value })}
                  />
                </div>
              </div>
              <p className="text-xs text-muted-foreground">Os restantes dados podem ser completados depois na ficha do cliente.</p>
            </div>
          )}
          <DialogFooter>
            <Button type="button" variant="outline" onClick={() => setDraft(null)}>Cancelar</Button>
            <Button type="button" onClick={save} disabled={isPending || !draft || draft.name.trim().length < 2}>
              {isPending && <Loader2 className="h-4 w-4 animate-spin" />}
              Criar cliente
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
