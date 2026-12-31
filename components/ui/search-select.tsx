"use client"

import { useMemo, useState } from "react"
import * as Popover from "@radix-ui/react-popover"
import { Check, ChevronDown, Plus } from "lucide-react"
import { cn } from "@/lib/utils"

export interface SearchSelectOption {
  value: string
  label: string
  // Texto extra pelo qual também se pode procurar (telefone, cliente…).
  keywords?: string
}

interface SearchSelectProps {
  options: SearchSelectOption[]
  value: string
  onChange: (value: string) => void
  placeholder: string
  searchPlaceholder?: string
  // Com esta função a lista mostra "Adicionar novo", com o texto já escrito.
  onCreate?: (typed: string) => void
  createLabel?: string
  disabled?: boolean
  id?: string
}

function normalize(text: string): string {
  return text.normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase()
}

export function SearchSelect({
  options,
  value,
  onChange,
  placeholder,
  searchPlaceholder = "Escreva para procurar…",
  onCreate,
  createLabel = "Adicionar novo",
  disabled,
  id,
}: SearchSelectProps) {
  const [open, setOpen] = useState(false)
  const [query, setQuery] = useState("")
  const [active, setActive] = useState(0)

  const matches = useMemo(() => {
    const words = normalize(query).split(/\s+/).filter(Boolean)
    if (words.length === 0) return options
    return options.filter((option) => {
      const text = normalize(`${option.label} ${option.keywords ?? ""}`)
      return words.every((word) => text.includes(word))
    })
  }, [options, query])

  const selected = options.find((option) => option.value === value)

  const close = () => {
    setOpen(false)
    setQuery("")
    setActive(0)
  }

  const pick = (option: SearchSelectOption) => {
    onChange(option.value)
    close()
  }

  const create = () => {
    const typed = query.trim()
    close()
    onCreate?.(typed)
  }

  const onKeyDown = (event: React.KeyboardEvent) => {
    if (event.key === "ArrowDown") {
      event.preventDefault()
      setActive((index) => Math.min(index + 1, matches.length - 1))
    } else if (event.key === "ArrowUp") {
      event.preventDefault()
      setActive((index) => Math.max(index - 1, 0))
    } else if (event.key === "Enter") {
      // Dentro de um formulário, Enter não pode submetê-lo.
      event.preventDefault()
      if (matches[active]) pick(matches[active])
      else if (onCreate) create()
    }
  }

  return (
    <Popover.Root open={open} onOpenChange={(next) => (next ? setOpen(true) : close())}>
      <Popover.Trigger asChild>
        <button
          type="button"
          id={id}
          role="combobox"
          aria-expanded={open}
          aria-controls={undefined}
          disabled={disabled}
          className="flex h-9 w-full items-center justify-between gap-2 rounded-md border border-input bg-white px-3 py-2 text-left text-sm shadow-sm focus:outline-none focus:ring-1 focus:ring-ring disabled:cursor-not-allowed disabled:opacity-50"
        >
          <span className={cn("truncate", !selected && "text-muted-foreground")}>
            {selected?.label ?? placeholder}
          </span>
          <ChevronDown className="h-4 w-4 shrink-0 opacity-50" />
        </button>
      </Popover.Trigger>
      <Popover.Portal>
        <Popover.Content
          align="start"
          sideOffset={4}
          className="z-50 w-[var(--radix-popover-trigger-width)] min-w-56 rounded-md border bg-white p-1 shadow-md"
        >
          <input
            autoFocus
            value={query}
            onChange={(event) => {
              setQuery(event.target.value)
              setActive(0)
            }}
            onKeyDown={onKeyDown}
            placeholder={searchPlaceholder}
            aria-label={searchPlaceholder}
            className="mb-1 h-9 w-full rounded-sm border-b bg-transparent px-2 text-sm outline-none placeholder:text-muted-foreground"
          />
          <ul role="listbox" className="max-h-60 overflow-y-auto">
            {matches.map((option, index) => (
              <li key={option.value} role="option" aria-selected={option.value === value}>
                <button
                  type="button"
                  onClick={() => pick(option)}
                  onMouseEnter={() => setActive(index)}
                  className={cn(
                    "flex w-full items-center gap-2 rounded-sm px-2 py-2 text-left text-sm",
                    index === active && "bg-accent"
                  )}
                >
                  <span className="min-w-0 flex-1">
                    <span className="block truncate">{option.label}</span>
                    {option.keywords && (
                      <span className="block truncate text-xs text-muted-foreground">{option.keywords}</span>
                    )}
                  </span>
                  {option.value === value && <Check className="h-4 w-4 shrink-0" />}
                </button>
              </li>
            ))}
            {matches.length === 0 && (
              <li className="px-2 py-2 text-sm text-muted-foreground">Sem resultados</li>
            )}
          </ul>
          {onCreate && (
            <button
              type="button"
              onClick={create}
              className="mt-1 flex w-full items-center gap-2 rounded-sm border-t px-2 py-2 text-left text-sm font-medium text-primary hover:bg-accent"
            >
              <Plus className="h-4 w-4 shrink-0" />
              <span className="truncate">
                {createLabel}
                {query.trim() && ` "${query.trim()}"`}
              </span>
            </button>
          )}
        </Popover.Content>
      </Popover.Portal>
    </Popover.Root>
  )
}
