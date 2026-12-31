"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { CheckCircle, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { setMaintenanceCompleted } from "@/app/actions/maintenance"
import { toast } from "@/hooks/use-toast"

export function MaintenanceStatusButton({ id, completed }: { id: string; completed: boolean }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const toggle = () => {
    startTransition(async () => {
      const result = await setMaintenanceCompleted(id, !completed)
      if (result.success) {
        toast({
          title: completed ? "Manutenção reaberta" : "Manutenção concluída",
          description: completed ? undefined : "Fica no histórico do veículo.",
        })
        router.refresh()
      } else {
        toast({ title: "Erro", description: result.error, variant: "destructive" })
      }
    })
  }

  const Icon = isPending ? Loader2 : completed ? RotateCcw : CheckCircle

  return (
    <Button
      variant={completed ? "ghost" : "outline"}
      size="sm"
      className="h-7 px-2 text-xs"
      onClick={toggle}
      disabled={isPending}
    >
      <Icon className={`h-3.5 w-3.5 ${isPending ? "animate-spin" : ""}`} />
      {completed ? "Reabrir" : "Concluir"}
    </Button>
  )
}
