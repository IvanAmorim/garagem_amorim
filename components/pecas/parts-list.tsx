"use client"

import { useRef, useState } from "react"
import { Copy, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Checkbox } from "@/components/ui/checkbox"
import { toast } from "@/hooks/use-toast"
import { cn } from "@/lib/utils"

export interface PartsListItem {
  key: string
  description: string
  reference?: string | null
  quantity: number
  purchased?: boolean
  fromStock?: boolean
}

export interface NewPart {
  description: string
  reference?: string
  quantity: number
}

interface PartsListProps {
  items: PartsListItem[]
  onAdd: (part: NewPart) => void
  onRemove: (key: string) => void
  // Sem esta função a lista não mostra a caixa "comprado".
  onTogglePurchased?: (key: string, purchased: boolean) => void
  // Primeira linha do texto copiado, para a loja saber de que carro se trata.
  copyHeader?: string
  // Botões extra na linha de ações da lista.
  actions?: React.ReactNode
  disabled?: boolean
  // Textos próprios quando a lista não é a de uma manutenção.
  emptyHint?: string
  addPlaceholder?: string
  purchasedLabel?: string
}

export function partsListText(items: PartsListItem[], header?: string): string {
  const lines = items
    .filter((item) => !item.purchased)
    .map((item) => `${item.quantity} × ${item.description}${item.reference ? ` (${item.reference})` : ""}`)
  return [header, ...lines].filter(Boolean).join("\n")
}

export function PartsList({
  items,
  onAdd,
  onRemove,
  onTogglePurchased,
  copyHeader,
  actions,
  disabled,
  emptyHint = "Lista vazia. Escreva a peça e carregue em Enter, ou vá buscá-la a um serviço anterior.",
  addPlaceholder = "Peça a comprar (ex.: Óleo 5W30 5L)",
  purchasedLabel = "Comprado",
}: PartsListProps) {
  const [description, setDescription] = useState("")
  const [reference, setReference] = useState("")
  const [quantity, setQuantity] = useState("1")
  const descriptionRef = useRef<HTMLInputElement>(null)

  const add = () => {
    const text = description.trim()
    if (!text) return
    const parsedQuantity = Number(quantity.replace(",", "."))
    onAdd({
      description: text,
      reference: reference.trim() || undefined,
      quantity: parsedQuantity > 0 ? parsedQuantity : 1,
    })
    setDescription("")
    setReference("")
    setQuantity("1")
    descriptionRef.current?.focus()
  }

  // Enter acrescenta a peça em vez de submeter o formulário onde a lista estiver.
  const addOnEnter = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key !== "Enter") return
    event.preventDefault()
    add()
  }

  const copy = async () => {
    await navigator.clipboard.writeText(partsListText(items, copyHeader))
    toast({ title: "Lista copiada" })
  }

  const pending = items.filter((item) => !item.purchased).length

  return (
    <div className="space-y-3">
      {items.length === 0 && (
        <p className="text-xs text-muted-foreground">{emptyHint}</p>
      )}
      {items.length > 0 && (
        <ul className="space-y-1.5">
          {items.map((item) => (
            <li key={item.key} className="flex items-start gap-2 text-sm pointer-coarse:items-center">
              <label className="flex flex-1 min-w-0 items-start gap-2 pointer-coarse:py-2">
                {onTogglePurchased && (
                  <Checkbox
                    className="mt-0.5"
                    aria-label={`${purchasedLabel}: ${item.description}`}
                    checked={!!item.purchased}
                    disabled={disabled}
                    onCheckedChange={(checked) => onTogglePurchased(item.key, checked === true)}
                  />
                )}
                <span className={cn("flex-1 min-w-0", item.purchased && "line-through text-muted-foreground")}>
                  {item.fromStock && (
                    <span className="mr-2 rounded bg-muted px-1.5 py-0.5 text-[10px] font-medium uppercase text-muted-foreground">
                      Stock
                    </span>
                  )}
                  {item.quantity} × {item.description}
                  {item.reference && (
                    <span className="ml-2 text-xs text-muted-foreground font-mono">{item.reference}</span>
                  )}
                </span>
              </label>
              <Button
                type="button"
                variant="ghost"
                size="icon-sm"
                className="h-6 w-6 pointer-coarse:h-9 pointer-coarse:w-9 text-muted-foreground"
                aria-label={`Remover ${item.description}`}
                disabled={disabled}
                onClick={() => onRemove(item.key)}
              >
                <X className="h-3.5 w-3.5" />
              </Button>
            </li>
          ))}
        </ul>
      )}

      <div className="flex gap-2">
        <Input
          className="w-16"
          inputMode="decimal"
          aria-label="Quantidade"
          value={quantity}
          onChange={(e) => setQuantity(e.target.value)}
          onKeyDown={addOnEnter}
        />
        <Input
          ref={descriptionRef}
          className="flex-1 min-w-0"
          placeholder={addPlaceholder}
          aria-label="Descrição da peça"
          value={description}
          onChange={(e) => setDescription(e.target.value)}
          onKeyDown={addOnEnter}
        />
        <Input
          className="w-28 hidden sm:block"
          placeholder="Referência"
          aria-label="Referência"
          value={reference}
          onChange={(e) => setReference(e.target.value)}
          onKeyDown={addOnEnter}
        />
        <Button type="button" variant="outline" size="icon" aria-label="Adicionar peça" disabled={disabled} onClick={add}>
          <Plus className="h-4 w-4" />
        </Button>
      </div>

      <div className="flex flex-wrap items-center gap-1 empty:hidden">
        {pending > 0 && (
          <Button type="button" variant="ghost" size="sm" className="h-7 pointer-coarse:h-9 px-2 text-xs" onClick={copy}>
            <Copy className="h-3.5 w-3.5" />
            Copiar lista ({pending})
          </Button>
        )}
        {actions}
      </div>
    </div>
  )
}
