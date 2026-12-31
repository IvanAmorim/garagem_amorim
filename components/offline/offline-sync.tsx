"use client"

import { useEffect, useState } from "react"
import { usePathname, useRouter } from "next/navigation"
import { WifiOff } from "lucide-react"
import { Button } from "@/components/ui/button"
import { refreshSnapshot } from "@/lib/offline/sync"

// Mantém no telemóvel a cópia das manutenções em aberto e envia o que ficou por
// sincronizar. Corre a cada mudança de página, para a cópia estar sempre fresca.
export function OfflineSync() {
  const pathname = usePathname()
  const router = useRouter()
  const [offline, setOffline] = useState(false)

  useEffect(() => {
    const timer = setTimeout(async () => {
      const before = sessionStorage.getItem("garagem:synced-at")
      if (await refreshSnapshot()) {
        sessionStorage.setItem("garagem:synced-at", String(Date.now()))
        // Primeira sincronização da sessão: pode ter trazido trabalho feito sem rede.
        if (!before) router.refresh()
      }
    }, 800)
    return () => clearTimeout(timer)
  }, [pathname, router])

  useEffect(() => {
    const update = () => setOffline(!navigator.onLine)
    update()
    const onOnline = () => {
      update()
      void refreshSnapshot().then(() => router.refresh())
    }
    window.addEventListener("offline", update)
    window.addEventListener("online", onOnline)
    return () => {
      window.removeEventListener("offline", update)
      window.removeEventListener("online", onOnline)
    }
  }, [router])

  if (!offline) return null

  return (
    <div className="fixed inset-x-4 top-16 z-40 mx-auto flex max-w-sm items-center gap-3 rounded-xl border border-warning/40 bg-background p-3 shadow-lg">
      <WifiOff className="h-4 w-4 shrink-0 text-warning" />
      <p className="flex-1 text-sm">Sem rede. Continue a anotar no modo offline.</p>
      <Button size="sm" onClick={() => window.location.assign(window.location.pathname)}>Abrir</Button>
    </div>
  )
}
