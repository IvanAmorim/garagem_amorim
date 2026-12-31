import { getMaintenanceRecords } from "@/app/actions/maintenance"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Plus, Search, Wrench, ShoppingCart, ClipboardList, Gauge, Calendar, User, Package, FileText, StickyNote, Edit } from "lucide-react"
import Link from "next/link"
import { formatDate, formatCurrency } from "@/lib/utils"
import { formatUsage } from "@/lib/vehicle-usage"
import type { Metadata } from "next"
import { DeleteMaintenanceButton } from "@/components/manutencoes/delete-maintenance-button"
import { MaintenanceStatusButton } from "@/components/manutencoes/maintenance-status-button"
import { getMaintenanceTypeLabel } from "@/lib/maintenance"
import { NextServiceInfo } from "@/components/veiculos/next-service"

export const metadata: Metadata = { title: "Manutenções" }

export default async function ManutencoesPage({
  searchParams,
}: {
  searchParams: Promise<{ search?: string }>
}) {
  const { search } = await searchParams
  const records = await getMaintenanceRecords({ search, status: "OPEN" })

  return (
    <div className="p-4 lg:p-6 space-y-4">
      <div className="flex items-center justify-between">
        <div>
          <h1 className="text-xl font-bold">Manutenções</h1>
          <p className="text-sm text-muted-foreground">
            {records.length} em aberto · as concluídas ficam no histórico do veículo
          </p>
        </div>
        <div className="flex gap-2">
          <Button asChild variant="outline">
            <Link href="/pedido-pecas">
              <ShoppingCart className="h-4 w-4" />
              <span className="hidden sm:inline">Pedido de Peças</span>
            </Link>
          </Button>
          <Button asChild>
            <Link href="/manutencoes/nova">
              <Plus className="h-4 w-4" />
              <span className="hidden sm:inline">Nova Manutenção</span>
            </Link>
          </Button>
        </div>
      </div>

      <form className="relative">
        <Search className="absolute left-3 top-1/2 -translate-y-1/2 h-4 w-4 text-muted-foreground" />
        <Input
          name="search"
          defaultValue={search}
          placeholder="Pesquisar por cliente, veículo ou descrição..."
          className="pl-9"
        />
      </form>

      {records.length === 0 ? (
        <Card className="p-12 text-center">
          <Wrench className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="font-medium">Nenhuma manutenção em aberto</p>
          {!search && (
            <Button asChild className="mt-4">
              <Link href="/manutencoes/nova"><Plus className="h-4 w-4" />Nova Manutenção</Link>
            </Button>
          )}
        </Card>
      ) : (
        <div className="space-y-3">
          {records.map((record) => {
            const quoteItems = record.quote?.items ?? []
            const laborItems = record.quote?.laborItems ?? []
            const quoteHours = laborItems.reduce((s, i) => s + Number(i.hours), 0)
            const displayHours = quoteHours > 0 ? quoteHours : (Number(record.laborHours) > 0 ? Number(record.laborHours) : null)
            const partsToBuy = record.partsRequestItems.filter((item) => !item.purchased)

            return (
              <Card key={record.id} className="p-4 hover:shadow-sm transition-shadow">
                <div className="space-y-3">
                  {/* Header row */}
                  <div className="flex flex-wrap items-start justify-between gap-2">
                    <div className="flex items-center gap-2 min-w-0">
                      <div className="w-8 h-8 rounded-lg bg-primary/10 flex items-center justify-center">
                        <Wrench className="h-4 w-4 text-primary" />
                      </div>
                      <div>
                        <Link href={`/manutencoes/${record.id}`} className="font-medium text-sm hover:text-primary block">
                          {record.customer.name}
                        </Link>
                        <Link href={`/veiculos/${record.vehicle.id}`} className="text-xs text-primary hover:underline">
                          {record.vehicle.plate} · {record.vehicle.brand} {record.vehicle.model}
                        </Link>
                      </div>
                    </div>
                    <div className="flex flex-wrap items-center justify-end gap-2 ml-auto">
                      {record.type && (
                        <Badge variant="secondary" className="text-xs">
                          {getMaintenanceTypeLabel(record.type)}
                        </Badge>
                      )}
                      <span className="text-xs text-muted-foreground flex items-center gap-1">
                        <Calendar className="h-3 w-3" />
                        {formatDate(record.date)}
                      </span>
                      <div className="flex items-center gap-2">
                        <MaintenanceStatusButton id={record.id} completed={false} />
                        <Button variant="ghost" size="icon-sm" asChild>
                          <Link href={`/manutencoes/${record.id}/editar`} aria-label="Editar dados">
                            <Edit className="h-3.5 w-3.5" />
                          </Link>
                        </Button>
                        <DeleteMaintenanceButton id={record.id} description={record.description} />
                      </div>
                    </div>
                  </div>

                  {/* Work done */}
                  <Link href={`/manutencoes/${record.id}`} className="block group">
                    <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-0.5">Trabalho</p>
                    <p className="text-sm group-hover:text-primary">{record.description}</p>
                  </Link>

                  {/* Materials from linked quote */}
                  {quoteItems.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                        Material utilizado ({quoteItems.length} artigo{quoteItems.length !== 1 ? "s" : ""})
                      </p>
                      <div className="space-y-0.5">
                        {quoteItems.slice(0, 4).map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span className="flex items-center gap-1 text-muted-foreground">
                              <Package className="h-3 w-3 flex-shrink-0" />
                              {Number(item.quantity)} × {item.description}
                            </span>
                            <span className="text-muted-foreground flex-shrink-0 ml-2">
                              {formatCurrency(Number(item.unitPrice) * (1 - Number(item.discountPct) / 100) * Number(item.quantity))}
                            </span>
                          </div>
                        ))}
                        {quoteItems.length > 4 && (
                          <p className="text-xs text-muted-foreground">+{quoteItems.length - 4} mais artigos</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Labor from linked quote */}
                  {laborItems.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">Mão de obra</p>
                      <div className="space-y-0.5">
                        {laborItems.map((item, idx) => (
                          <div key={idx} className="flex items-center justify-between text-xs">
                            <span className="text-muted-foreground">{item.description} ({Number(item.hours)}h)</span>
                            <span className="text-muted-foreground flex-shrink-0 ml-2">
                              {formatCurrency(Number(item.total))}
                            </span>
                          </div>
                        ))}
                      </div>
                    </div>
                  )}

                  {/* Parts still to buy */}
                  {partsToBuy.length > 0 && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-1">
                        Peças por comprar ({partsToBuy.length})
                      </p>
                      <div className="space-y-0.5">
                        {partsToBuy.slice(0, 4).map((item) => (
                          <p key={item.id} className="flex items-center gap-1 text-xs text-muted-foreground">
                            <ShoppingCart className="h-3 w-3 flex-shrink-0" />
                            {Number(item.quantity)} × {item.description}
                          </p>
                        ))}
                        {partsToBuy.length > 4 && (
                          <p className="text-xs text-muted-foreground">+{partsToBuy.length - 4} mais</p>
                        )}
                      </div>
                    </div>
                  )}

                  {/* Observations */}
                  {record.notes && (
                    <div>
                      <p className="text-xs font-medium text-muted-foreground uppercase tracking-wide mb-0.5">Observações</p>
                      <p className="text-xs text-muted-foreground flex gap-1">
                        <StickyNote className="h-3 w-3 flex-shrink-0 mt-0.5" />
                        {record.notes}
                      </p>
                    </div>
                  )}

                  {/* Footer info */}
                  <div className="flex flex-wrap gap-x-3 gap-y-1 text-xs text-muted-foreground border-t pt-2">
                    {!!record.mileage && (
                      <span className="flex items-center gap-1">
                        <Gauge className="h-3 w-3" />{formatUsage(record.mileage, record.vehicle.kind)}
                      </span>
                    )}
                    <NextServiceInfo next={record} currentMileage={null} kind={record.vehicle.kind} />
                    {record.technician && (
                      <span className="flex items-center gap-1">
                        <User className="h-3 w-3" />{record.technician.name}
                      </span>
                    )}
                    {displayHours != null && (
                      <span>{displayHours}h registadas{quoteHours > 0 ? " (orçamento)" : ""}</span>
                    )}
                    <span className="flex flex-wrap items-center gap-x-3 gap-y-1 sm:ml-auto whitespace-nowrap max-sm:w-full">
                      <Link href={`/manutencoes/${record.id}`} className="flex items-center gap-1 text-primary font-medium hover:underline pointer-coarse:py-2">
                        <ClipboardList className="h-3 w-3" />Folha de serviço
                      </Link>
                      <Link href={`/pedido-pecas?manutencao=${record.id}`} className="flex items-center gap-1 text-primary hover:underline pointer-coarse:py-2">
                        <ShoppingCart className="h-3 w-3" />
                        {record.partsRequestItems.length > 0 ? "Pedido de peças" : "Criar pedido de peças"}
                      </Link>
                      {record.quote && (
                        <Link href={`/orcamentos/${record.quote.id}`} className="flex items-center gap-1 text-primary hover:underline pointer-coarse:py-2">
                          <FileText className="h-3 w-3" />{record.quote.number}
                        </Link>
                      )}
                    </span>
                  </div>
                </div>
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
