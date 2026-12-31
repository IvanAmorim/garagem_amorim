// O que o telemóvel guarda para trabalhar sem rede: só as manutenções em aberto
// e só o que a folha de serviço precisa para anotar durante a reparação.

export interface OfflinePart {
  id: string
  description: string
  reference: string | null
  quantity: number
  purchased: boolean
}

export interface OfflineJob {
  id: string
  title: string
  subtitle: string
  description: string
  typeLabel: string | null
  date: string
  usage: string | null
  nextService: string | null
  quoteNumber: string | null
  notes: string
  parts: OfflinePart[]
  materials: { description: string; reference: string | null; quantity: number }[]
  // Concluída sem rede: sai do telemóvel assim que a sincronização a confirmar.
  completedOffline?: boolean
}

export type OfflineOperation =
  | { type: "notes"; maintenanceId: string; notes: string }
  | { type: "partAdd"; maintenanceId: string; part: Omit<OfflinePart, "purchased"> }
  | { type: "partPurchased"; maintenanceId: string; partId: string; purchased: boolean }
  | { type: "partRemove"; maintenanceId: string; partId: string }
  | { type: "complete"; maintenanceId: string }

export const OFFLINE_SYNC_TAG = "offline-outbox"
