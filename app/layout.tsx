import type { Metadata, Viewport } from "next"
import { SerwistProvider } from "@serwist/turbopack/react"
import { Geist } from "next/font/google"
import "./globals.css"
import { Providers } from "@/components/providers"
import { Toaster } from "@/components/ui/toaster"

const geist = Geist({
  variable: "--font-geist-sans",
  subsets: ["latin"],
})

export const metadata: Metadata = {
  title: {
    default: "Garagem Amorim",
    template: "%s | Oficina Mecânica",
  },
  description: "Sistema de gestão para oficina mecânica",
  icons: { apple: "/icons/apple-touch-icon.png" },
  appleWebApp: { capable: true, title: "Garagem Amorim", statusBarStyle: "default" },
}

// resizes-content: com o teclado aberto a página encolhe, e os botões no fundo dos
// diálogos (por exemplo "Enviar") não ficam escondidos atrás dele.
export const viewport: Viewport = { themeColor: "#1e3a5f", interactiveWidget: "resizes-content" }

export default function RootLayout({
  children,
}: {
  children: React.ReactNode
}) {
  return (
    <html lang="pt" className={`${geist.variable} h-full`}>
      <body className="h-full antialiased">
        <SerwistProvider swUrl="/serwist/sw.js" disable={process.env.NODE_ENV === "development"}>
          <Providers>
            {children}
            <Toaster />
          </Providers>
        </SerwistProvider>
      </body>
    </html>
  )
}
