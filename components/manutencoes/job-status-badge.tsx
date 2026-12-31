import { Badge } from "@/components/ui/badge"

interface JobStatusBadgeProps {
  status: "OPEN" | "COMPLETED"
  quoteStatus?: string | null
}

// Um só estado para o serviço, em vez de mostrar o da manutenção e o do orçamento.
export function JobStatusBadge({ status, quoteStatus }: JobStatusBadgeProps) {
  if (status === "OPEN") return <Badge variant="warning" className="text-xs">Em execução</Badge>
  if (quoteStatus === "PAID") return <Badge variant="success" className="text-xs">Pago</Badge>
  if (quoteStatus === "COMPLETED") return <Badge variant="destructive" className="text-xs">Por pagar</Badge>
  return <Badge variant="secondary" className="text-xs">Concluída</Badge>
}
