import type { Metadata } from "next"
import { OfflineApp } from "@/components/offline/offline-app"

export const metadata: Metadata = { title: "Modo offline" }

// Página sem dados: o service worker guarda-a e serve-a quando não há rede.
// O conteúdo vem da cópia que está no telemóvel.
export default function OfflinePage() {
  return <OfflineApp />
}
