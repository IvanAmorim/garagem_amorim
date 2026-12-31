/// <reference lib="esnext" />
/// <reference lib="webworker" />
import type { PrecacheEntry, SerwistGlobalConfig } from "serwist"
import { NetworkOnly, Serwist } from "serwist"
import { flushOutbox } from "@/lib/offline/sync"
import { OFFLINE_SYNC_TAG } from "@/lib/offline/types"

declare global {
  interface WorkerGlobalScope extends SerwistGlobalConfig {
    __SW_MANIFEST: (PrecacheEntry | string)[] | undefined
  }
}

declare const self: ServiceWorkerGlobalScope

// As páginas são privadas e vêm sempre da rede: nada delas fica em cache. Sem rede
// (ou com rede que não responde a tempo) abre a app offline, que lê do telemóvel.
const serwist = new Serwist({
  precacheEntries: self.__SW_MANIFEST,
  skipWaiting: true,
  clientsClaim: true,
  runtimeCaching: [
    {
      matcher: ({ request, sameOrigin }) => sameOrigin && request.mode === "navigate",
      handler: new NetworkOnly({ networkTimeoutSeconds: 8 }),
    },
  ],
  fallbacks: {
    entries: [{ url: "/offline", matcher: ({ request }) => request.destination === "document" }],
  },
})

// Background Sync: o browser acorda o service worker quando a rede volta, mesmo com
// a app fechada. Falhar faz o browser tentar outra vez mais tarde.
self.addEventListener("sync", (event) => {
  const sync = event as ExtendableEvent & { tag: string }
  if (sync.tag !== OFFLINE_SYNC_TAG) return
  sync.waitUntil(
    flushOutbox().then((result) => {
      if (result === "failed") throw new Error("Sincronização adiada")
    })
  )
})

serwist.addEventListeners()
