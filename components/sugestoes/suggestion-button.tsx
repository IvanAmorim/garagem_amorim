"use client"

import { useEffect, useRef, useState, useTransition } from "react"
import { usePathname } from "next/navigation"
import { ImagePlus, Lightbulb, Loader2, Send, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Textarea } from "@/components/ui/textarea"
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogFooter,
  DialogHeader,
  DialogTitle,
} from "@/components/ui/dialog"
import { toast } from "@/hooks/use-toast"
import {
  SUGGESTION_IMAGE_TYPES,
  SUGGESTION_MAX_SCREENSHOT_BYTES,
  SUGGESTION_MAX_SCREENSHOTS,
} from "@/lib/validations"

interface Screenshot {
  file: File
  previewUrl: string
}

async function compressScreenshot(file: File): Promise<File> {
  // Carregada só quando há uma captura: o botão está em todas as páginas.
  const { default: imageCompression } = await import("browser-image-compression")
  const compressed = await imageCompression(file, {
    maxSizeMB: (SUGGESTION_MAX_SCREENSHOT_BYTES / (1024 * 1024)) * 0.8,
    maxWidthOrHeight: 1600,
    fileType: "image/jpeg",
    useWebWorker: true,
  })
  return new File([compressed], "captura.jpg", { type: "image/jpeg" })
}

export function SuggestionButton() {
  const pathname = usePathname()
  const [open, setOpen] = useState(false)
  const [message, setMessage] = useState("")
  const [screenshots, setScreenshots] = useState<Screenshot[]>([])
  const [isPending, startTransition] = useTransition()
  const fileInputRef = useRef<HTMLInputElement>(null)

  const reset = () => {
    screenshots.forEach((s) => URL.revokeObjectURL(s.previewUrl))
    setScreenshots([])
    setMessage("")
  }

  const addImages = async (files: File[]) => {
    const images = files.filter((f) => SUGGESTION_IMAGE_TYPES.includes(f.type))
    const room = SUGGESTION_MAX_SCREENSHOTS - screenshots.length
    if (images.length === 0) return
    if (room <= 0) {
      toast({ title: `Máximo de ${SUGGESTION_MAX_SCREENSHOTS} capturas`, variant: "destructive" })
      return
    }
    try {
      const compressed = await Promise.all(images.slice(0, room).map(compressScreenshot))
      setScreenshots((current) => [
        ...current,
        ...compressed.map((file) => ({ file, previewUrl: URL.createObjectURL(file) })),
      ])
    } catch {
      toast({ title: "Não foi possível ler a imagem", variant: "destructive" })
    }
  }

  useEffect(() => {
    if (!open) return
    const onPaste = (event: ClipboardEvent) => {
      const files = Array.from(event.clipboardData?.files ?? [])
      if (files.some((f) => f.type.startsWith("image/"))) {
        event.preventDefault()
        void addImages(files)
      }
    }
    window.addEventListener("paste", onPaste)
    return () => window.removeEventListener("paste", onPaste)
    // addImages depende do número actual de capturas
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, screenshots.length])

  const removeScreenshot = (index: number) => {
    setScreenshots((current) => {
      URL.revokeObjectURL(current[index].previewUrl)
      return current.filter((_, i) => i !== index)
    })
  }

  const canSubmit = message.trim().length >= 3 && !isPending

  const submit = () => {
    if (!canSubmit) return
    startTransition(async () => {
      const formData = new FormData()
      formData.append("message", message)
      formData.append("page", pathname)
      screenshots.forEach((s) => formData.append("screenshots", s.file))

      try {
        const response = await fetch("/api/sugestoes", { method: "POST", body: formData })
        if (!response.ok) {
          const body = await response.json().catch(() => null)
          throw new Error(body?.error ?? "Erro ao enviar")
        }
        toast({ title: "Sugestão enviada", description: "Obrigado!" })
        reset()
        setOpen(false)
      } catch (error) {
        toast({
          title: "Erro ao enviar",
          description: error instanceof Error ? error.message : undefined,
          variant: "destructive",
        })
      }
    })
  }

  return (
    <>
      <Button
        onClick={() => setOpen(true)}
        className="fixed right-4 bottom-20 lg:bottom-6 lg:right-6 z-40 h-11 rounded-full shadow-lg"
        aria-label="Enviar sugestão"
      >
        <Lightbulb className="h-4 w-4" />
        <span className="hidden sm:inline">Sugestão</span>
      </Button>

      <Dialog open={open} onOpenChange={setOpen}>
        <DialogContent
          onDragOver={(e) => e.preventDefault()}
          onDrop={(e) => {
            e.preventDefault()
            void addImages(Array.from(e.dataTransfer.files))
          }}
        >
          <DialogHeader>
            <DialogTitle>Sugestão de melhoria</DialogTitle>
            <DialogDescription>
              Escreva o que gostava de ver melhorado. Pode colar uma captura de ecrã (Ctrl+V) ou
              arrastá-la para aqui.
            </DialogDescription>
          </DialogHeader>

          <Textarea
            autoFocus
            rows={4}
            maxLength={4000}
            placeholder="O que podia ser melhor?"
            aria-label="Sugestão"
            value={message}
            onChange={(e) => setMessage(e.target.value)}
            onKeyDown={(e) => {
              if (e.key === "Enter" && (e.ctrlKey || e.metaKey)) submit()
            }}
          />

          <div className="flex flex-wrap items-center gap-2">
            {screenshots.map((screenshot, index) => (
              <div key={screenshot.previewUrl} className="relative">
                {/* eslint-disable-next-line @next/next/no-img-element */}
                <img
                  src={screenshot.previewUrl}
                  alt={`Captura ${index + 1}`}
                  className="h-16 w-24 rounded-md border object-cover"
                />
                <button
                  type="button"
                  onClick={() => removeScreenshot(index)}
                  aria-label={`Remover captura ${index + 1}`}
                  className="absolute -right-1.5 -top-1.5 flex h-5 w-5 items-center justify-center rounded-full bg-destructive text-destructive-foreground shadow"
                >
                  <X className="h-3 w-3" />
                </button>
              </div>
            ))}
            {screenshots.length < SUGGESTION_MAX_SCREENSHOTS && (
              <Button
                type="button"
                variant="outline"
                size="sm"
                onClick={() => fileInputRef.current?.click()}
              >
                <ImagePlus className="h-4 w-4" />
                Adicionar captura
              </Button>
            )}
            <input
              ref={fileInputRef}
              type="file"
              accept={SUGGESTION_IMAGE_TYPES.join(",")}
              multiple
              className="hidden"
              onChange={(e) => {
                void addImages(Array.from(e.target.files ?? []))
                e.target.value = ""
              }}
            />
          </div>

          <DialogFooter>
            <Button onClick={submit} disabled={!canSubmit}>
              {isPending ? <Loader2 className="h-4 w-4 animate-spin" /> : <Send className="h-4 w-4" />}
              Enviar
            </Button>
          </DialogFooter>
        </DialogContent>
      </Dialog>
    </>
  )
}
