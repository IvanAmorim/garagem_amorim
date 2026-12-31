export const MAINTENANCE_TYPES = [
  "PERIODIC_SERVICE",
  "BRAKES",
  "TIMING",
  "CLUTCH",
  "TIRES",
  "DIAGNOSTIC",
  "REPAIR",
  "OTHER",
] as const

export type MaintenanceTypeValue = (typeof MAINTENANCE_TYPES)[number]

interface MaintenanceTypeInfo {
  label: string
  // Texto que pré-preenche a descrição do serviço.
  template: string
}

export const MAINTENANCE_TYPE_INFO: Record<MaintenanceTypeValue, MaintenanceTypeInfo> = {
  PERIODIC_SERVICE: {
    label: "Revisão periódica / troca de óleo",
    template:
      "Revisão periódica: troca de óleo e filtro de óleo, filtro de ar, filtro de habitáculo e filtro de combustível. Verificação de níveis, travões, pneus e luzes.",
  },
  BRAKES: { label: "Travões", template: "Substituição de discos e calços de travão." },
  TIMING: {
    label: "Distribuição",
    template: "Substituição do kit de distribuição e bomba de água.",
  },
  CLUTCH: { label: "Embraiagem", template: "Substituição do kit de embraiagem." },
  TIRES: { label: "Pneus", template: "Substituição de pneus e equilibragem." },
  DIAGNOSTIC: { label: "Diagnóstico", template: "Diagnóstico de avaria." },
  REPAIR: { label: "Reparação", template: "" },
  OTHER: { label: "Outro", template: "" },
}

export function getMaintenanceTypeLabel(type: string | null | undefined): string | null {
  if (!type) return null
  return MAINTENANCE_TYPE_INFO[type as MaintenanceTypeValue]?.label ?? type
}

// Serviço que se repete por intervalo: tem próxima revisão e peças recorrentes.
export function isRecurringService(type: string | null | undefined): boolean {
  return type === "PERIODIC_SERVICE"
}

export const SERVICE_INTERVAL_KM = 15000
export const SERVICE_INTERVAL_MONTHS = 12

// Datas no formato dos campos <input type="date"> (AAAA-MM-DD).
export function defaultNextServiceDate(date: string): string {
  const next = new Date(`${date}T00:00:00Z`)
  if (Number.isNaN(next.getTime())) return ""
  next.setUTCMonth(next.getUTCMonth() + SERVICE_INTERVAL_MONTHS)
  return next.toISOString().split("T")[0]
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
}

const ENGINE_OIL = /\bOLEO\b/
const OTHER_OIL = /\b(DIRE\w*|CAIXA|TRAV\w*|HIDRAUL\w*|FILTRO)\b/
const ANY_FILTER = /\bFILTROS?\b/

interface PartLike {
  description: string
  reference?: string | null
}

export function isEngineOil(part: PartLike): boolean {
  const text = normalize(part.description)
  return ENGINE_OIL.test(text) && !OTHER_OIL.test(text)
}

export function isFilter(part: PartLike): boolean {
  return ANY_FILTER.test(normalize(part.description))
}

export interface PreviousService {
  quoteId: string
  quoteNumber: string
  date: Date
  mileage: number | null
  description: string
  type: string | null
  parts: { description: string; reference: string | null; quantity: number }[]
}

// Serviço anterior a mostrar por omissão: o último do mesmo tipo. Os registos
// antigos não têm tipo, por isso numa revisão conta também o último que levou
// óleo e filtro; sem nenhum dos dois, o mais recente.
export function pickDefaultService(
  services: PreviousService[],
  type: string | null | undefined
): PreviousService | undefined {
  const sameType = type ? services.find((service) => service.type === type) : undefined
  const looksLikeService = isRecurringService(type)
    ? services.find((s) => s.parts.some(isEngineOil) && s.parts.some(isFilter))
    : undefined
  return sameType ?? looksLikeService ?? services[0]
}

export interface NextService {
  nextServiceDate: Date | null
  nextServiceMileage: number | null
}

export function isServiceOverdue(
  next: NextService,
  currentMileage: number | null,
  today: Date = new Date()
): boolean {
  if (next.nextServiceDate && next.nextServiceDate < today) return true
  return (
    next.nextServiceMileage != null &&
    currentMileage != null &&
    currentMileage >= next.nextServiceMileage
  )
}
