import { CalendarClock } from "lucide-react"
import { Badge } from "@/components/ui/badge"
import { formatDate } from "@/lib/utils"
import { isServiceOverdue, type NextService } from "@/lib/maintenance"

export function NextServiceInfo({
  next,
  currentMileage,
}: {
  next: NextService | undefined
  currentMileage: number | null
}) {
  if (!next || (!next.nextServiceDate && next.nextServiceMileage == null)) return null

  const parts = [
    next.nextServiceDate ? formatDate(next.nextServiceDate) : null,
    next.nextServiceMileage != null ? `${next.nextServiceMileage.toLocaleString("pt-PT")} km` : null,
  ].filter(Boolean)

  return (
    <span className="inline-flex items-center gap-1.5 text-xs">
      <CalendarClock className="h-3.5 w-3.5 text-muted-foreground" />
      <span className="text-muted-foreground">Próxima revisão:</span>
      <span className="font-medium">{parts.join(" · ")}</span>
      {isServiceOverdue(next, currentMileage) && (
        <Badge variant="destructive" className="text-[10px] px-1.5 py-0">Em atraso</Badge>
      )}
    </span>
  )
}
