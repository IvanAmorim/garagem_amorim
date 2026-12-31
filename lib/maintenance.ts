export const MAINTENANCE_TYPES = [
  "OIL_CHANGE",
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
  OIL_CHANGE: {
    label: "Troca de óleo",
    template: "Troca de óleo e filtro de óleo.",
  },
  PERIODIC_SERVICE: {
    label: "Revisão periódica",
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

// Tipos que se repetem por intervalo: têm próxima revisão e peças recorrentes.
export function isRecurringService(type: string | null | undefined): boolean {
  return type === "OIL_CHANGE" || type === "PERIODIC_SERVICE"
}

function normalize(text: string): string {
  return text
    .normalize("NFD")
    .replace(/[\u0300-\u036f]/g, "")
    .toUpperCase()
}

const ENGINE_OIL = /\bOLEO\b/
const OTHER_OIL = /\b(DIRE\w*|CAIXA|TRAV\w*|HIDRAUL\w*|FILTRO)\b/
const OIL_FILTER = /\bFILTRO\b.*\bOLEO\b/
const ANY_FILTER = /\bFILTROS?\b/
const SPARK_PLUGS = /\bVELAS?\b/
const OIL_ECO_TAX = /ECO-?\s?LUB|ECOTAXA/

interface PartLike {
  description: string
  reference?: string | null
}

export function isEngineOil(part: PartLike): boolean {
  const text = normalize(part.description)
  return ENGINE_OIL.test(text) && !OTHER_OIL.test(text)
}

// Consumíveis que se voltam a pedir numa revisão do mesmo tipo.
export function isServicePart(part: PartLike, type: MaintenanceTypeValue): boolean {
  const description = normalize(part.description)
  const text = `${description} ${normalize(part.reference ?? "")}`
  if (isEngineOil(part) || OIL_ECO_TAX.test(text)) return true
  if (type === "OIL_CHANGE") return OIL_FILTER.test(description)
  return ANY_FILTER.test(description) || SPARK_PLUGS.test(description)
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
