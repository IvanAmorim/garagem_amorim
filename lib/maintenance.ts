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

interface ServiceComponent {
  // Como aparece na descrição; a caixa de seleção mostra o mesmo texto.
  text: string
  preselected?: boolean
}

interface MaintenanceTypeInfo {
  label: string
  // Início da descrição gerada; os componentes marcados completam a frase.
  intro: string
  components: ServiceComponent[]
}

// Dentro de um tipo, nenhum texto pode estar contido noutro: é pelo texto que
// se reconhecem os componentes marcados numa descrição já guardada.
export const MAINTENANCE_TYPE_INFO: Record<MaintenanceTypeValue, MaintenanceTypeInfo> = {
  PERIODIC_SERVICE: {
    label: "Revisão periódica / troca de óleo",
    intro: "Revisão periódica:",
    components: [
      { text: "troca de óleo", preselected: true },
      { text: "filtro de óleo", preselected: true },
      { text: "filtro de ar" },
      { text: "filtro de habitáculo" },
      { text: "filtro de combustível" },
      { text: "velas" },
      { text: "líquido de travões" },
      { text: "líquido de refrigeração" },
      { text: "escovas limpa-vidros" },
      { text: "verificação de níveis, travões, pneus e luzes", preselected: true },
    ],
  },
  BRAKES: {
    label: "Travões",
    intro: "Travões: substituição de",
    components: [
      { text: "discos da frente" },
      { text: "calços da frente" },
      { text: "discos de trás" },
      { text: "calços de trás" },
      { text: "maxilas" },
      { text: "tambores" },
      { text: "tubos flexíveis" },
      { text: "líquido de travões" },
    ],
  },
  TIMING: {
    label: "Distribuição",
    intro: "Distribuição: substituição de",
    components: [
      { text: "kit de distribuição", preselected: true },
      { text: "bomba de água" },
      { text: "correia de acessórios" },
      { text: "tensor da correia" },
      { text: "líquido de refrigeração" },
    ],
  },
  CLUTCH: {
    label: "Embraiagem",
    intro: "Embraiagem: substituição de",
    components: [
      { text: "kit de embraiagem", preselected: true },
      { text: "volante bimassa" },
      { text: "rolamento de encosto" },
      { text: "bomba de embraiagem" },
      { text: "óleo da caixa" },
    ],
  },
  TIRES: {
    label: "Pneus",
    intro: "Pneus:",
    components: [
      { text: "substituição dos pneus da frente" },
      { text: "substituição dos pneus de trás" },
      { text: "equilibragem" },
      { text: "alinhamento da direção" },
      { text: "válvulas novas" },
      { text: "reparação de furo" },
    ],
  },
  DIAGNOSTIC: {
    label: "Diagnóstico",
    intro: "Diagnóstico de avaria:",
    components: [
      { text: "leitura de códigos de avaria" },
      { text: "teste de estrada" },
      { text: "teste de bateria e alternador" },
      { text: "verificação de fugas" },
    ],
  },
  REPAIR: {
    label: "Reparação",
    intro: "Reparação: substituição de",
    components: [
      { text: "amortecedores" },
      { text: "molas" },
      { text: "braços de suspensão" },
      { text: "rótulas" },
      { text: "rolamentos de roda" },
      { text: "bateria" },
      { text: "alternador" },
      { text: "motor de arranque" },
      { text: "correia de acessórios" },
      { text: "escape" },
      { text: "radiador" },
      { text: "termóstato" },
      { text: "velas de incandescência" },
      { text: "injetores" },
    ],
  },
  OTHER: { label: "Outro", intro: "", components: [] },
}

export function preselectedComponents(type: MaintenanceTypeValue): string[] {
  return MAINTENANCE_TYPE_INFO[type].components.filter((c) => c.preselected).map((c) => c.text)
}

// Descrição do serviço a partir dos componentes marcados, pela ordem do catálogo.
// Sem nada marcado não há texto gerado: a descrição fica por conta de quem escreve.
export function buildDescription(type: MaintenanceTypeValue | "", selected: string[]): string {
  if (!type) return ""
  const { intro, components } = MAINTENANCE_TYPE_INFO[type]
  const parts = components.map((c) => c.text).filter((text) => selected.includes(text))
  if (parts.length === 0) return ""
  const list = parts.length > 1 ? `${parts.slice(0, -1).join(", ")} e ${parts[parts.length - 1]}` : parts[0]
  return `${intro} ${list}.`
}

export function detectComponents(type: MaintenanceTypeValue | "", description: string): string[] {
  if (!type) return []
  const text = description.toLowerCase()
  return MAINTENANCE_TYPE_INFO[type].components.map((c) => c.text).filter((c) => text.includes(c))
}

export function getMaintenanceTypeLabel(type: string | null | undefined): string | null {
  if (!type) return null
  return MAINTENANCE_TYPE_INFO[type as MaintenanceTypeValue]?.label ?? type
}

// Serviço que se repete por intervalo: tem próxima revisão e peças recorrentes.
export function isRecurringService(type: string | null | undefined): boolean {
  return type === "PERIODIC_SERVICE"
}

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
