"use client"

import { useRef, useState } from "react"
import { Textarea } from "@/components/ui/textarea"
import { updateMaintenanceNotes } from "@/app/actions/maintenance"

type SaveState = "saved" | "pending" | "saving" | "error"

const SAVE_DELAY_MS = 1200

const stateLabel: Record<SaveState, string> = {
  saved: "Guardado",
  pending: "A guardar...",
  saving: "A guardar...",
  error: "Não foi possível guardar. Verifique a ligação.",
}

// Notas da folha de serviço: guardam-se sozinhas enquanto se escreve.
export function ServiceNotes({ maintenanceId, initialNotes }: { maintenanceId: string; initialNotes: string }) {
  const [notes, setNotes] = useState(initialNotes)
  const [state, setState] = useState<SaveState>("saved")
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null)
  const latest = useRef(initialNotes)

  const save = async () => {
    if (timer.current) clearTimeout(timer.current)
    timer.current = null
    const value = latest.current
    setState("saving")
    try {
      const result = await updateMaintenanceNotes(maintenanceId, value)
      // Se entretanto se escreveu mais, há outra gravação agendada.
      if (latest.current === value) setState(result.success ? "saved" : "error")
    } catch {
      setState("error")
    }
  }

  const change = (value: string) => {
    setNotes(value)
    latest.current = value
    setState("pending")
    if (timer.current) clearTimeout(timer.current)
    timer.current = setTimeout(save, SAVE_DELAY_MS)
  }

  return (
    <div className="space-y-1.5">
      <Textarea
        rows={5}
        value={notes}
        placeholder="Anotações durante a reparação: o que foi encontrado, medições, o que falta fazer..."
        aria-label="Notas da folha de serviço"
        onChange={(e) => change(e.target.value)}
        onBlur={() => {
          if (timer.current) save()
        }}
      />
      <p
        className={`text-xs ${state === "error" ? "text-destructive" : "text-muted-foreground"}`}
        aria-live="polite"
      >
        {stateLabel[state]}
      </p>
    </div>
  )
}
