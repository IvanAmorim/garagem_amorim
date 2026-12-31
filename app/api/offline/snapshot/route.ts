import { NextResponse } from "next/server"
import { auth } from "@/auth"
import { db } from "@/lib/db"
import { formatDate } from "@/lib/utils"
import { getMaintenanceTypeLabel } from "@/lib/maintenance"
import { formatUsage } from "@/lib/vehicle-usage"
import type { OfflineJob } from "@/lib/offline/types"

// Manutenções em aberto com o mínimo para a folha de serviço funcionar sem rede.
export async function GET() {
  if (!(await auth())) return NextResponse.json({ error: "Não autenticado" }, { status: 401 })

  const records = await db.maintenanceRecord.findMany({
    where: { status: "OPEN" },
    orderBy: { updatedAt: "desc" },
    take: 100,
    include: {
      customer: { select: { name: true, phone: true } },
      vehicle: { select: { plate: true, brand: true, model: true, year: true, kind: true, engineCode: true } },
      partsRequestItems: { orderBy: { createdAt: "asc" } },
      quote: {
        select: {
          number: true,
          items: { select: { description: true, reference: true, quantity: true } },
        },
      },
    },
  })

  const jobs: OfflineJob[] = records.map((record) => {
    const { vehicle, customer } = record
    const nextService = [
      record.nextServiceDate ? formatDate(record.nextServiceDate) : null,
      record.nextServiceMileage != null ? formatUsage(record.nextServiceMileage, vehicle.kind) : null,
    ].filter(Boolean)

    return {
      id: record.id,
      title: `${vehicle.plate} · ${vehicle.brand} ${vehicle.model}${vehicle.year ? ` (${vehicle.year})` : ""}`,
      subtitle: [customer.name, customer.phone, vehicle.engineCode && `motor ${vehicle.engineCode}`]
        .filter(Boolean)
        .join(" · "),
      description: record.description,
      typeLabel: record.type ? getMaintenanceTypeLabel(record.type) : null,
      date: formatDate(record.date),
      usage: record.mileage ? formatUsage(record.mileage, vehicle.kind) : null,
      nextService: nextService.length ? nextService.join(" · ") : null,
      quoteNumber: record.quote?.number ?? null,
      notes: record.notes ?? "",
      parts: record.partsRequestItems.map((item) => ({
        id: item.id,
        description: item.description,
        reference: item.reference,
        quantity: Number(item.quantity),
        purchased: item.purchased,
      })),
      materials: (record.quote?.items ?? []).map((item) => ({
        description: item.description,
        reference: item.reference,
        quantity: Number(item.quantity),
      })),
    }
  })

  return NextResponse.json({ jobs }, { headers: { "Cache-Control": "no-store" } })
}
