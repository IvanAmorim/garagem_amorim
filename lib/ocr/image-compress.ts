import sharp from "sharp"

// Um A4 fotografado precisa de ~2000 px de largura para os números da tabela se lerem.
const MAX_WIDTH = 2200
const JPEG_QUALITY = 88

export async function compressInvoiceImage(file: File): Promise<{ buffer: Buffer; mimeType: string }> {
  const input = Buffer.from(await file.arrayBuffer())

  const compressed = await sharp(input)
    .resize({ width: MAX_WIDTH, withoutEnlargement: true })
    .jpeg({ quality: JPEG_QUALITY, progressive: true })
    .toBuffer()

  return { buffer: compressed, mimeType: "image/jpeg" }
}
