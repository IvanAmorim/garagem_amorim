"use client"

import { useState } from "react"
import { Loader2, Mail, MessageCircle, Send } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { toast } from "@/hooks/use-toast"
import { formatCurrency } from "@/lib/utils"

interface SendQuoteButtonProps {
  quoteId: string
  quoteNumber: string
  total: number
  customer: { name: string; phone?: string | null; email?: string | null }
  workshopName?: string
}

type Channel = "whatsapp" | "email"

// Número no formato que o WhatsApp espera: só dígitos, com indicativo.
function whatsappNumber(phone: string | null | undefined): string {
  const digits = (phone ?? "").replace(/\D/g, "")
  return digits.length === 9 ? `351${digits}` : digits
}

function download(file: File) {
  const url = URL.createObjectURL(file)
  const link = document.createElement("a")
  link.href = url
  link.download = file.name
  link.click()
  URL.revokeObjectURL(url)
}

// Envia o PDF ao cliente. No telemóvel o PDF segue anexado pela partilha do
// sistema; onde o navegador não partilha ficheiros, descarrega-o e abre a
// conversa ou o email já escritos, ficando só o anexo por juntar.
export function SendQuoteButton({ quoteId, quoteNumber, total, customer, workshopName }: SendQuoteButtonProps) {
  const [busy, setBusy] = useState(false)

  const subject = `${workshopName ?? "Oficina"} · ${quoteNumber}`
  const message = `Olá ${customer.name.split(" ")[0]}, segue o documento ${quoteNumber} no valor de ${formatCurrency(total)}.${workshopName ? ` ${workshopName}` : ""}`

  const send = async (channel: Channel) => {
    setBusy(true)
    try {
      const response = await fetch(`/api/pdf/quote/${quoteId}`)
      if (!response.ok) throw new Error("Não foi possível gerar o PDF")
      const file = new File([await response.blob()], `${quoteNumber}.pdf`, { type: "application/pdf" })

      // Só no telemóvel: no computador a partilha do sistema não chega ao WhatsApp do cliente.
      const onPhone = window.matchMedia("(pointer: coarse)").matches
      if (onPhone && navigator.canShare?.({ files: [file] })) {
        await navigator.share({ files: [file], title: subject, text: message })
        return
      }

      download(file)
      const target =
        channel === "whatsapp"
          ? `https://wa.me/${whatsappNumber(customer.phone)}?text=${encodeURIComponent(message)}`
          : `mailto:${customer.email ?? ""}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(message)}`
      window.open(target, "_blank", "noopener")
      toast({
        title: "PDF descarregado",
        description: "Junte o ficheiro à mensagem que se abriu antes de enviar.",
      })
    } catch (error) {
      // Fechar a folha de partilha sem enviar não é um erro.
      if (error instanceof DOMException && error.name === "AbortError") return
      toast({
        title: "Erro ao enviar",
        description: error instanceof Error ? error.message : "Tente novamente",
        variant: "destructive",
      })
    } finally {
      setBusy(false)
    }
  }

  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button size="sm" variant="outline" className="h-8" disabled={busy}>
          {busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
          Enviar
        </Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onClick={() => send("whatsapp")}>
          <MessageCircle className="h-4 w-4 mr-2" />
          WhatsApp{customer.phone ? ` · ${customer.phone}` : " (sem telefone na ficha)"}
        </DropdownMenuItem>
        <DropdownMenuItem onClick={() => send("email")}>
          <Mail className="h-4 w-4 mr-2" />
          Email{customer.email ? ` · ${customer.email}` : " (sem email na ficha)"}
        </DropdownMenuItem>
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
