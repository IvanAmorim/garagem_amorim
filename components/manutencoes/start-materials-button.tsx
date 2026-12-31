"use client"

import { useTransition } from "react"
import { useRouter } from "next/navigation"
import { Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ensureMaintenanceQuote } from "@/app/actions/maintenance"
import { toast } from "@/hooks/use-toast"

export function StartMaterialsButton({ maintenanceId }: { maintenanceId: string }) {
  const router = useRouter()
  const [isPending, startTransition] = useTransition()

  const start = () => {
    startTransition(async () => {
      const result = await ensureMaintenanceQuote(maintenanceId)
      if (result.success) router.refresh()
      else toast({ title: "Erro", description: result.error, variant: "destructive" })
    })
  }

  return (
    <Button onClick={start} disabled={isPending}>
      {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}
      Registar material, mão de obra e faturas
    </Button>
  )
}
