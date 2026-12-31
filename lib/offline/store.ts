import type { OfflineJob, OfflineOperation } from "./types"

// IndexedDB sem bibliotecas: este módulo corre na página e no service worker.
const DB_NAME = "garagem-offline"
const JOBS = "jobs"
const OUTBOX = "outbox"

function open(): Promise<IDBDatabase> {
  return new Promise((resolve, reject) => {
    const request = indexedDB.open(DB_NAME, 1)
    request.onupgradeneeded = () => {
      request.result.createObjectStore(JOBS, { keyPath: "id" })
      request.result.createObjectStore(OUTBOX, { autoIncrement: true })
    }
    request.onsuccess = () => resolve(request.result)
    request.onerror = () => reject(request.error)
  })
}

async function run<T>(
  stores: string[],
  mode: IDBTransactionMode,
  work: (tx: IDBTransaction) => IDBRequest<T> | void
): Promise<T | undefined> {
  const db = await open()
  try {
    return await new Promise<T | undefined>((resolve, reject) => {
      const tx = db.transaction(stores, mode)
      const request = work(tx)
      tx.oncomplete = () => resolve(request ? request.result : undefined)
      tx.onerror = () => reject(tx.error)
      tx.onabort = () => reject(tx.error)
    })
  } finally {
    db.close()
  }
}

export async function getJobs(): Promise<OfflineJob[]> {
  return (await run<OfflineJob[]>([JOBS], "readonly", (tx) => tx.objectStore(JOBS).getAll())) ?? []
}

export async function getJob(id: string): Promise<OfflineJob | undefined> {
  return run<OfflineJob>([JOBS], "readonly", (tx) => tx.objectStore(JOBS).get(id))
}

export async function putJob(job: OfflineJob): Promise<void> {
  await run([JOBS], "readwrite", (tx) => void tx.objectStore(JOBS).put(job))
}

// Substitui tudo pelo estado do servidor: o que já não está em aberto sai do telemóvel.
export async function replaceJobs(jobs: OfflineJob[]): Promise<void> {
  await run([JOBS], "readwrite", (tx) => {
    const store = tx.objectStore(JOBS)
    store.clear()
    for (const job of jobs) store.put(job)
  })
}

export interface QueuedOperation {
  key: IDBValidKey
  operation: OfflineOperation
}

export async function getOutbox(): Promise<QueuedOperation[]> {
  const db = await open()
  try {
    return await new Promise((resolve, reject) => {
      const queued: QueuedOperation[] = []
      const cursor = db.transaction([OUTBOX], "readonly").objectStore(OUTBOX).openCursor()
      cursor.onsuccess = () => {
        const current = cursor.result
        if (!current) return resolve(queued)
        queued.push({ key: current.key, operation: current.value })
        current.continue()
      }
      cursor.onerror = () => reject(cursor.error)
    })
  } finally {
    db.close()
  }
}

// As notas são gravadas a cada pausa na escrita: só a última versão interessa.
export async function enqueue(operation: OfflineOperation): Promise<void> {
  const stale =
    operation.type === "notes"
      ? (await getOutbox()).filter(
          (queued) =>
            queued.operation.type === "notes" &&
            queued.operation.maintenanceId === operation.maintenanceId
        )
      : []
  await run([OUTBOX], "readwrite", (tx) => {
    const store = tx.objectStore(OUTBOX)
    for (const queued of stale) store.delete(queued.key)
    store.add(operation)
  })
}

// Apaga o que foi sincronizado e as manutenções concluídas que já estão no servidor.
export async function clearSynced(keys: IDBValidKey[]): Promise<void> {
  const completed = (await getJobs()).filter((job) => job.completedOffline)
  await run([JOBS, OUTBOX], "readwrite", (tx) => {
    for (const key of keys) tx.objectStore(OUTBOX).delete(key)
    for (const job of completed) tx.objectStore(JOBS).delete(job.id)
  })
}

export function clearOfflineData(): Promise<void> {
  return new Promise((resolve) => {
    const request = indexedDB.deleteDatabase(DB_NAME)
    request.onsuccess = request.onerror = request.onblocked = () => resolve()
  })
}
