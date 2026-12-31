import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import type { Metadata } from "next"
import { ArrowLeft, Edit, FileText, Gauge, Package, StickyNote, Calendar, Download } from "lucide-react"
import { auth } from "@/auth"
import { db } from "@/lib/db"
import { Button } from "@/components/ui/button"
import { Badge } from "@/components/ui/badge"
import { Card, CardContent, CardHeader, CardTitle } from "@/components/ui/card"
import { decimalToNumber, formatCurrency, formatDate } from "@/lib/utils"
import { formatUsage } from "@/lib/vehicle-usage"
import { JobStatusBadge } from "@/components/manutencoes/job-status-badge"
import { QuotePayments } from "@/components/orcamentos/quote-payments"
import { QuoteStatusButton } from "@/components/orcamentos/quote-status-button"
import { SendQuoteButton } from "@/components/orcamentos/send-quote-button"
import { isWorkDone } from "@/lib/quote-status"
import { getMaintenanceTypeLabel } from "@/lib/maintenance"
import { MaintenanceStatusButton } from "@/components/manutencoes/maintenance-status-button"
import { ServiceNotes } from "@/components/manutencoes/service-notes"
import { StartMaterialsButton } from "@/components/manutencoes/start-materials-button"
import { PendingInvoiceItems } from "@/components/manutencoes/pending-invoice-items"
import { NextServiceInfo } from "@/components/veiculos/next-service"
import { PartsRequest } from "@/components/pecas/parts-request"
import { QuoteItemsManager } from "@/components/orcamentos/quote-items-manager"
import { InvoiceUploadSection } from "@/components/ocr/invoice-upload-section"

export const metadata: Metadata = { title: "Folha de Serviço" }

export default async function FolhaServicoPage({ params }: { params: Promise<{ id: string }> }) {
  const session = await auth()
  if (!session) redirect("/login")

  const { id } = await params
  const record = await db.maintenanceRecord.findUnique({
    where: { id },
    include: {
      customer: { select: { id: true, name: true, phone: true, email: true } },
      vehicle: true,
      technician: { select: { name: true } },
      partsRequestItems: { orderBy: { createdAt: "asc" } },
      quote: {
        include: {
          items: { include: { stockItem: { select: { id: true, name: true, unit: true } } } },
          laborItems: true,
          payments: { orderBy: { paidAt: "asc" } },
        },
      },
    },
  })
  if (!record) notFound()

  const { quote, vehicle } = record
  const [stockItems, pendingInvoiceItems, invoices] = quote
    ? await Promise.all([
        db.stockItem.findMany({
          select: { id: true, name: true, internalRef: true, salePrice: true, unit: true, quantity: true },
          where: { status: { not: "OUT_OF_STOCK" } },
          orderBy: { name: "asc" },
        }),
        db.extractedInvoiceItem.findMany({
          where: { status: "UNASSIGNED", uploadedDocument: { quoteId: quote.id } },
          orderBy: { createdAt: "asc" },
        }),
        db.uploadedDocument.findMany({
          where: { quoteId: quote.id },
          orderBy: { uploadedAt: "desc" },
          select: {
            id: true,
            name: true,
            invoiceRef: true,
            invoiceDate: true,
            supplierName: true,
            totalsMatch: true,
            totalsNote: true,
            image: { select: { documentId: true } },
          },
        }),
      ])
    : [[], [], []]

  const completed = record.status === "COMPLETED"
  const vehicleLabel = `${vehicle.plate} · ${vehicle.brand} ${vehicle.model}${vehicle.year ? ` (${vehicle.year})` : ""}`

  return (
    <div className="p-4 lg:p-6 space-y-4 max-w-4xl">
      <div className="flex items-start justify-between gap-3">
        <div className="flex items-start gap-3 min-w-0">
          <Button variant="ghost" size="icon-sm" asChild>
            <Link href="/manutencoes"><ArrowLeft className="h-4 w-4" /></Link>
          </Button>
          <div className="min-w-0">
            <div className="flex flex-wrap items-center gap-2">
              <h1 className="text-xl font-bold">Folha de Serviço</h1>
              <JobStatusBadge status={record.status} quoteStatus={quote?.status} />
              {record.type && <Badge variant="secondary">{getMaintenanceTypeLabel(record.type)}</Badge>}
            </div>
            <Link href={`/veiculos/${vehicle.id}`} className="text-sm font-medium text-primary hover:underline">
              {vehicleLabel}
            </Link>
            <p className="text-sm text-muted-foreground">
              <Link href={`/clientes/${record.customer.id}`} className="hover:text-primary">{record.customer.name}</Link>
              {record.customer.phone ? ` · ${record.customer.phone}` : ""}
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center justify-end gap-2 flex-shrink-0">
          {completed && quote && <QuoteStatusButton quoteId={quote.id} status={quote.status} allowUndo />}
          {quote?.status !== "PAID" && <MaintenanceStatusButton id={record.id} completed={completed} />}
          <Button asChild size="sm" variant="outline">
            <Link href={`/manutencoes/${record.id}/editar`}>
              <Edit className="h-4 w-4" />
              <span className="hidden sm:inline">Dados</span>
            </Link>
          </Button>
        </div>
      </div>

      <Card className="p-4 space-y-2">
        <p className="text-sm whitespace-pre-wrap">{record.description}</p>
        <div className="flex flex-wrap gap-x-4 gap-y-1 text-xs text-muted-foreground border-t pt-2">
          <span className="flex items-center gap-1"><Calendar className="h-3 w-3" />{formatDate(record.date)}</span>
          {!!record.mileage && (
            <span className="flex items-center gap-1">
              <Gauge className="h-3 w-3" />{formatUsage(record.mileage, vehicle.kind)}
            </span>
          )}
          {record.technician?.name && <span>{record.technician.name}</span>}
          <NextServiceInfo next={record} currentMileage={null} kind={vehicle.kind} />
        </div>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <StickyNote className="h-4 w-4" />Notas
          </CardTitle>
        </CardHeader>
        <CardContent>
          <ServiceNotes maintenanceId={record.id} initialNotes={record.notes ?? ""} />
        </CardContent>
      </Card>

      <Card>
        <CardHeader className="pb-3">
          <CardTitle className="text-base flex items-center gap-2">
            <Package className="h-4 w-4" />Pedido de Peças
          </CardTitle>
        </CardHeader>
        <CardContent>
          <PartsRequest
            maintenanceId={record.id}
            vehicleId={vehicle.id}
            type={record.type}
            quoteId={record.quoteId}
            copyHeader={`${vehicleLabel}${vehicle.engineCode ? ` · motor ${vehicle.engineCode}` : ""}`}
            items={record.partsRequestItems.map((item) => ({
              id: item.id,
              description: item.description,
              reference: item.reference,
              quantity: Number(item.quantity),
              purchased: item.purchased,
                    fromStock: item.fromStock,
            }))}
          />
        </CardContent>
      </Card>

      {quote ? (
        <>
          <QuoteItemsManager
            quoteId={quote.id}
            quoteNumber={quote.number}
            defaultLaborRate={decimalToNumber(quote.laborHourRate ?? 50)}
            defaultTaxRate={decimalToNumber(quote.taxRate)}
            items={quote.items.map((i) => ({
              id: i.id,
              description: i.description,
              reference: i.reference,
              quantity: Number(i.quantity),
              unitPrice: Number(i.unitPrice),
              discountPct: Number(i.discountPct ?? 0),
              taxRate: Number(i.taxRate),
              total: Number(i.total),
              stockItem: i.stockItem,
              customerDiscountApplied: i.customerDiscountApplied,
              purchaseUnitPrice: i.purchaseUnitPrice != null ? Number(i.purchaseUnitPrice) : null,
              supplierInvoiceRef: i.supplierInvoiceRef,
            }))}
            laborItems={quote.laborItems.map((i) => ({
              id: i.id,
              description: i.description,
              hours: decimalToNumber(i.hours),
              hourRate: decimalToNumber(i.hourRate),
              total: decimalToNumber(i.total),
            }))}
            stockItems={stockItems.map((s) => ({
              id: s.id,
              name: s.name,
              internalRef: s.internalRef,
              salePrice: s.salePrice === null ? null : decimalToNumber(s.salePrice),
              discountPrice: null,
              unit: s.unit,
              quantity: decimalToNumber(s.quantity),
            }))}
          />

          <PendingInvoiceItems
            maintenanceId={record.id}
            quoteId={quote.id}
            customerId={record.customerId}
            vehicleId={record.vehicleId}
            items={pendingInvoiceItems.map((item) => ({
              id: item.id,
              description: item.description,
              reference: item.reference,
              quantity: Number(item.quantity),
              total: Number(item.total),
              needsReview: item.needsReview,
            }))}
          />
          <InvoiceUploadSection defaultQuoteId={quote.id} />
          {invoices.length > 0 && (
            <Card className="p-4 space-y-1.5">
              <p className="text-sm font-medium">Faturas enviadas ({invoices.length})</p>
              {invoices.map((invoice) => (
                <div key={invoice.id} className="flex items-start justify-between gap-2 text-xs text-muted-foreground">
                  <span className="min-w-0">
                    <span className="block truncate">
                      {invoice.invoiceRef ?? invoice.name}
                      {invoice.invoiceDate ? ` · ${formatDate(invoice.invoiceDate)}` : ""}
                      {invoice.supplierName ? ` · ${invoice.supplierName}` : ""}
                    </span>
                    {invoice.totalsMatch === false && (
                      <span className="block text-destructive">{invoice.totalsNote}</span>
                    )}
                    {invoice.totalsMatch === true && <span className="block">Contas conferidas com o total do documento</span>}
                  </span>
                  {invoice.image ? (
                    <a href={`/api/faturas/${invoice.id}`} target="_blank" className="text-primary hover:underline flex-shrink-0">
                      Ver fatura
                    </a>
                  ) : (
                    <span className="flex-shrink-0">imagem não guardada</span>
                  )}
                </div>
              ))}
            </Card>
          )}

          <Card className="p-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <p className="text-xs text-muted-foreground">Orçamento {quote.number} · total com IVA</p>
                <p className="text-lg font-bold">{formatCurrency(decimalToNumber(quote.total))}</p>
              </div>
              <div className="flex flex-wrap gap-2">
                {isWorkDone(quote.status) && (
                  <SendQuoteButton
                    quoteId={quote.id}
                    quoteNumber={quote.number}
                    total={decimalToNumber(quote.total)}
                    customer={record.customer}
                  />
                )}
                <Button asChild size="sm" variant="outline">
                  <a href={`/api/pdf/quote/${quote.id}`} target="_blank">
                    <Download className="h-4 w-4" />PDF
                  </a>
                </Button>
                <Button asChild size="sm" variant="outline">
                  <Link href={`/orcamentos/${quote.id}`}>
                    <FileText className="h-4 w-4" />Abrir orçamento
                  </Link>
                </Button>
              </div>
            </div>
            {decimalToNumber(quote.total) > 0 && (
              <div className="mt-3 border-t pt-3">
                <QuotePayments
                  quoteId={quote.id}
                  total={decimalToNumber(quote.total)}
                  status={quote.status}
                  payments={quote.payments.map((payment) => ({
                    id: payment.id,
                    amount: Number(payment.amount),
                    paidAt: payment.paidAt.toISOString(),
                    method: payment.method,
                  }))}
                />
              </div>
            )}
          </Card>
        </>
      ) : (
        <Card className="p-6 text-center space-y-3 border-dashed">
          <p className="text-sm text-muted-foreground">
            Esta manutenção ainda não tem orçamento. É nele que ficam o material do stock, a mão de obra e as faturas.
          </p>
          <StartMaterialsButton maintenanceId={record.id} />
        </Card>
      )}
    </div>
  )
}
