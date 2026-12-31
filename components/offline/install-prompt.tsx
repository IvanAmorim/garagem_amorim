"use client"

import { useEffect, useState } from "react"
import { Download, X } from "lucide-react"
import { Button } from "@/components/ui/button"

interface BeforeInstallPromptEvent extends Event {
  prompt: () => Promise<void>
  userChoice: Promise<{ outcome: "accepted" | "dismissed" }>
}

const DISMISSED_KEY = "garagem:install-dismissed"

export function InstallPrompt() {
  const [deferred, setDeferred] = useState<BeforeInstallPromptEvent | null>(null)

  useEffect(() => {
    const standalone = window.matchMedia("(display-mode: standalone)").matches
    let dismissed = false
    try {
      dismissed = localStorage.getItem(DISMISSED_KEY) === "1"
    } catch {}
    if (standalone || dismissed) return

    const onPrompt = (event: Event) => {
      event.preventDefault()
      setDeferred(event as BeforeInstallPromptEvent)
    }
    const onInstalled = () => setDeferred(null)
    window.addEventListener("beforeinstallprompt", onPrompt)
    window.addEventListener("appinstalled", onInstalled)
    return () => {
      window.removeEventListener("beforeinstallprompt", onPrompt)
      window.removeEventListener("appinstalled", onInstalled)
    }
  }, [])

  if (!deferred) return null

  // Fechada uma vez, não volta: nem pelo X, nem por recusar a janela do sistema.
  const dismiss = () => {
    try {
      localStorage.setItem(DISMISSED_KEY, "1")
    } catch {}
    setDeferred(null)
  }

  const install = async () => {
    await deferred.prompt()
    const { outcome } = await deferred.userChoice
    if (outcome === "dismissed") dismiss()
    else setDeferred(null)
  }

  return (
    <div className="fixed inset-x-4 bottom-[calc(8.5rem+env(safe-area-inset-bottom))] z-40 mx-auto flex max-w-sm items-center gap-3 rounded-xl border bg-background p-3 shadow-lg lg:bottom-6">
      <Download className="h-4 w-4 shrink-0 text-muted-foreground" />
      <p className="flex-1 text-sm">Instale a app no telemóvel para trabalhar também sem rede.</p>
      <Button size="sm" onClick={install}>Instalar</Button>
      <button type="button" onClick={dismiss} aria-label="Fechar" className="-m-2 p-3 text-muted-foreground hover:text-foreground">
        <X className="h-4 w-4" />
      </button>
    </div>
  )
}
