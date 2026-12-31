import { getOpenPartsRequests, getStockOptions } from "@/app/actions/parts-request"
import { getStockPurchaseItems } from "@/app/actions/stock-purchase"
import { StockPurchaseList } from "@/components/pecas/stock-purchase-list"
import { Card } from "@/components/ui/card"
import { Badge } from "@/components/ui/badge"
import { Button } from "@/components/ui/button"
import { Package, ShoppingCart } from "lucide-react"
import Link from "next/link"
import type { Metadata } from "next"
import { PartsRequest } from "@/components/pecas/parts-request"
import { getMaintenanceTypeLabel } from "@/lib/maintenance"

export const metadata: Metadata = { title: "Pedido de Peças" }

export default async function PedidoPecasPage({
  searchParams,
}: {
  searchParams: Promise<{ manutencao?: string }>
}) {
  const { manutencao } = await searchParams
  const [fetched, stockPurchases, stock] = await Promise.all([
    getOpenPartsRequests(manutencao),
    getStockPurchaseItems(),
    getStockOptions(),
  ])
  // O pedido aberto a partir de uma manutenção fica no topo.
  const records = [
    ...fetched.filter((record) => record.id === manutencao),
    ...fetched.filter((record) => record.id !== manutencao),
  ]
  const pending = records.reduce(
    (total, record) => total + record.partsRequestItems.filter((item) => !item.purchased).length,
    stockPurchases.length
  )

  return (
    <div className="p-4 lg:p-6 space-y-4">
      <div>
        <h1 className="text-xl font-bold">Pedido de Peças</h1>
        <p className="text-sm text-muted-foreground">
          {pending} peça{pending !== 1 ? "s" : ""} por comprar
        </p>
      </div>

      <Card id="stock" className="p-4 space-y-3">
        <div className="flex items-center gap-2">
          <Package className="h-4 w-4 text-muted-foreground" />
          <div>
            <p className="font-medium text-sm">Material para stock</p>
            <p className="text-xs text-muted-foreground">Compras sem manutenção associada</p>
          </div>
        </div>
        <StockPurchaseList items={stockPurchases} stock={stock} />
      </Card>

      {records.length === 0 ? (
        <Card className="p-12 text-center">
          <ShoppingCart className="h-10 w-10 text-muted-foreground mx-auto mb-3" />
          <p className="font-medium">Sem pedidos de peças</p>
          <p className="text-sm text-muted-foreground mt-1">
            Crie um a partir de uma manutenção em aberto, em &ldquo;Pedido de peças&rdquo;.
          </p>
          <Button asChild variant="outline" className="mt-4">
            <Link href="/manutencoes">Ver manutenções</Link>
          </Button>
        </Card>
      ) : (
        <div className="space-y-3">
          {records.map((record) => {
            const vehicle = `${record.vehicle.plate} · ${record.vehicle.brand} ${record.vehicle.model}${record.vehicle.year ? ` (${record.vehicle.year})` : ""}`
            return (
              <Card key={record.id} className={`p-4 space-y-3 ${record.id === manutencao ? "border-primary/40" : ""}`}>
                <div className="flex items-start justify-between gap-2">
                  <div className="min-w-0">
                    <Link href={`/veiculos/${record.vehicle.id}`} className="font-medium text-sm hover:text-primary">
                      {vehicle}
                    </Link>
                    <p className="text-xs text-muted-foreground truncate">
                      {record.customer.name} · {record.description}
                    </p>
                  </div>
                  {record.type && (
                    <Badge variant="secondary" className="text-xs flex-shrink-0">
                      {getMaintenanceTypeLabel(record.type)}
                    </Badge>
                  )}
                </div>
                <PartsRequest
                  maintenanceId={record.id}
                  vehicleId={record.vehicle.id}
                  type={record.type}
                  quoteId={record.quoteId}
                  copyHeader={`${vehicle}${record.vehicle.engineCode ? ` · motor ${record.vehicle.engineCode}` : ""}`}
                  items={record.partsRequestItems.map((item) => ({
                    id: item.id,
                    description: item.description,
                    reference: item.reference,
                    quantity: Number(item.quantity),
                    purchased: item.purchased,
                    fromStock: item.fromStock,
                  }))}
                />
              </Card>
            )
          })}
        </div>
      )}
    </div>
  )
}
