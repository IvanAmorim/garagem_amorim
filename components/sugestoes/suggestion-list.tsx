"use client"

import { useTransition } from "react"
import { Check, Lightbulb, RotateCcw, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card } from "@/components/ui/card"
import { deleteSuggestion, setSuggestionResolved } from "@/app/actions/suggestions"
import { toast } from "@/hooks/use-toast"
import { cn, formatDateTime } from "@/lib/utils"

interface SuggestionRow {
  id: string
  message: string
  page: string | null
  resolved: boolean
  createdAt: Date
  user: { name: string | null; email: string | null } | null
  screenshots: { id: string }[]
}

export function SuggestionList({ suggestions }: { suggestions: SuggestionRow[] }) {
  if (suggestions.length === 0) {
    return (
      <Card className="p-12 text-center">
        <Lightbulb className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
        <p className="font-medium">Ainda não há sugestões</p>
        <p className="text-sm text-muted-foreground mt-1">
          Chegam aqui as enviadas pelo botão &quot;Sugestão&quot;.
        </p>
      </Card>
    )
  }

  return (
    <div className="space-y-2">
      {suggestions.map((suggestion) => (
        <SuggestionCard key={suggestion.id} suggestion={suggestion} />
      ))}
    </div>
  )
}

function SuggestionCard({ suggestion }: { suggestion: SuggestionRow }) {
  const [isPending, startTransition] = useTransition()

  const run = (action: () => Promise<{ success: boolean }>, errorTitle: string) => {
    startTransition(async () => {
      try {
        await action()
      } catch {
        toast({ title: errorTitle, variant: "destructive" })
      }
    })
  }

  const handleDelete = () => {
    if (!confirm("Eliminar esta sugestão? Esta ação não pode ser revertida.")) return
    run(() => deleteSuggestion(suggestion.id), "Erro ao eliminar")
  }

  return (
    <Card className={cn("p-4 space-y-3", suggestion.resolved && "opacity-60")}>
      <div className="flex items-start justify-between gap-3">
        <div className="min-w-0 space-y-1">
          <div className="flex flex-wrap items-center gap-2 text-xs text-muted-foreground">
            <Badge variant={suggestion.resolved ? "success" : "warning"} className="text-[10px] py-0">
              {suggestion.resolved ? "Tratada" : "Por tratar"}
            </Badge>
            <span>{suggestion.user?.name ?? suggestion.user?.email ?? "Utilizador removido"}</span>
            <span>{formatDateTime(suggestion.createdAt)}</span>
            {suggestion.page && <code>{suggestion.page}</code>}
          </div>
          <p className="text-sm whitespace-pre-wrap break-words">{suggestion.message}</p>
        </div>
        <div className="flex flex-shrink-0 gap-1">
          <Button
            variant="ghost"
            size="icon-sm"
            disabled={isPending}
            aria-label={suggestion.resolved ? "Reabrir" : "Marcar como tratada"}
            title={suggestion.resolved ? "Reabrir" : "Marcar como tratada"}
            onClick={() =>
              run(
                () => setSuggestionResolved(suggestion.id, !suggestion.resolved),
                "Erro ao atualizar"
              )
            }
          >
            {suggestion.resolved ? <RotateCcw className="h-4 w-4" /> : <Check className="h-4 w-4" />}
          </Button>
          <Button
            variant="ghost"
            size="icon-sm"
            className="text-destructive hover:text-destructive"
            disabled={isPending}
            aria-label="Eliminar"
            title="Eliminar"
            onClick={handleDelete}
          >
            <Trash2 className="h-4 w-4" />
          </Button>
        </div>
      </div>

      {suggestion.screenshots.length > 0 && (
        <div className="flex flex-wrap gap-2">
          {suggestion.screenshots.map((screenshot, index) => {
            const url = `/api/sugestoes/capturas/${screenshot.id}`
            return (
              <a key={screenshot.id} href={url} target="_blank" rel="noreferrer">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={url}
                  alt={`Captura ${index + 1}`}
                  loading="lazy"
                  className="h-24 w-36 rounded-md border object-cover hover:opacity-80"
                />
              </a>
            )
          })}
        </div>
      )}
    </Card>
  )
}
