import { parseAtQr, type AtQrData } from "./at-qr"

interface DetectedCode {
  rawValue: string
}

interface BarcodeDetectorLike {
  detect(source: ImageBitmapSource): Promise<DetectedCode[]>
}

// Lê o código QR da fatura na foto original (antes de recortar ou comprimir).
// Devolve null quando o documento não tem QR, como as guias de separação, ou
// quando o browser não o sabe ler: o envio segue na mesma, só com OCR.
export async function readInvoiceQr(file: File): Promise<{ raw: string; data: AtQrData } | null> {
  const Detector = (globalThis as { BarcodeDetector?: new (options: { formats: string[] }) => BarcodeDetectorLike })
    .BarcodeDetector
  if (!Detector) return null
  try {
    const bitmap = await createImageBitmap(file)
    try {
      const codes = await new Detector({ formats: ["qr_code"] }).detect(bitmap)
      for (const code of codes) {
        const data = parseAtQr(code.rawValue)
        if (data) return { raw: code.rawValue, data }
      }
    } finally {
      bitmap.close()
    }
  } catch {
    // Foto ilegível para o detetor: trata-se como documento sem QR.
  }
  return null
}
