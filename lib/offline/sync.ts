import { clearSynced, getOutbox, replaceJobs } from "./store"
import { OFFLINE_SYNC_TAG, type OfflineJob } from "./types"

export type FlushResult = "empty" | "synced" | "failed"

async function flush(): Promise<FlushResult> {
  const queued = await getOutbox()
  if (queued.length === 0) return "empty"
  try {
    const response = await fetch("/api/offline/sync", {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      credentials: "same-origin",
      redirect: "manual",
      body: JSON.stringify({ operations: queued.map((item) => item.operation) }),
    })
    if (!response.ok) return "failed"
    await clearSynced(queued.map((item) => item.key))
    return "synced"
  } catch {
    return "failed"
  }
}

// Envia o que ficou por sincronizar. Um só envio de cada vez, entre a página e o
// service worker, para a mesma operação não seguir duas vezes.
export async function flushOutbox(): Promise<FlushResult> {
  if (typeof navigator !== "undefined" && navigator.locks) {
    return await navigator.locks.request("offline-flush", flush)
  }
  return flush()
}

// Traz do servidor as manutenções em aberto. Só substitui a cópia local depois de
// o que foi feito sem rede estar sincronizado, para não o perder.
export async function refreshSnapshot(): Promise<boolean> {
  if ((await flushOutbox()) === "failed") return false
  try {
    const response = await fetch("/api/offline/snapshot", { credentials: "same-origin", redirect: "manual" })
    if (!response.ok) return false
    const { jobs } = (await response.json()) as { jobs: OfflineJob[] }
    if ((await getOutbox()).length > 0) return false
    await replaceJobs(jobs)
    return true
  } catch {
    return false
  }
}

// Pede ao browser para sincronizar quando voltar a haver rede, mesmo com a app fechada.
export async function requestBackgroundSync(): Promise<void> {
  try {
    const registration = await navigator.serviceWorker?.ready
    const sync = (registration as unknown as { sync?: { register(tag: string): Promise<void> } })?.sync
    await sync?.register(OFFLINE_SYNC_TAG)
  } catch {
    // Sem Background Sync (iOS, Firefox) a sincronização acontece ao abrir a app.
  }
}
