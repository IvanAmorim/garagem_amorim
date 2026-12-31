import { NextRequest, NextResponse } from "next/server"
import { auth } from "@/auth"
import { db } from "@/lib/db"
import { parseAtQr } from "@/lib/ocr/at-qr"
import { openAiOcrExtract } from "@/lib/ocr/openai-invoice-ocr"
import { compressInvoiceImage } from "@/lib/ocr/image-compress"
import { formatDate } from "@/lib/utils"

// Duas leituras do modelo, no pior caso.
export const maxDuration = 60

const ALLOWED_TYPES = ["image/jpeg", "image/png", "image/webp"]
const MAX_SIZE = 15 * 1024 * 1024

// A mesma fatura enviada duas vezes duplicava as linhas por atribuir.
async function findDuplicate(invoiceRef: string | null, supplierNif: string | null) {
  if (!invoiceRef) return null
  return db.uploadedDocument.findFirst({
    where: {
      invoiceRef,
      // Sem NIF conhecido num dos lados, o número do documento decide.
      ...(supplierNif ? { OR: [{ supplierNif }, { supplierNif: null }] } : {}),
    },
    select: { uploadedAt: true, _count: { select: { extractedItems: true } } },
    orderBy: { uploadedAt: "desc" },
  })
}

function duplicateResponse(invoiceRef: string, duplicate: NonNullable<Awaited<ReturnType<typeof findDuplicate>>>) {
  return NextResponse.json(
    {
      duplicate: true,
      error: `O documento ${invoiceRef} já foi enviado em ${formatDate(duplicate.uploadedAt)} (${duplicate._count.extractedItems} artigos).`,
    },
    { status: 409 }
  )
}

export async function POST(request: NextRequest) {
  const session = await auth()
  if (!session) {
    return NextResponse.json({ error: "Não autenticado" }, { status: 401 })
  }

  try {
    const formData = await request.formData()
    const file = formData.get("file") as File | null
    const quoteId = formData.get("quoteId") as string | null
    const typedRef = (formData.get("invoiceRef") as string | null)?.trim() || null
    const typedDate = formData.get("invoiceDate") as string | null
    const force = formData.get("force") === "1"
    // Lido no telemóvel a partir da foto original; as guias de separação não o têm.
    const qr = parseAtQr(formData.get("qr") as string | null)

    if (!file) {
      return NextResponse.json({ error: "Ficheiro obrigatório" }, { status: 400 })
    }
    if (!ALLOWED_TYPES.includes(file.type)) {
      return NextResponse.json({ error: "Tipo de ficheiro não suportado. Usa JPG, PNG ou WEBP." }, { status: 400 })
    }
    if (file.size > MAX_SIZE) {
      return NextResponse.json({ error: "Ficheiro demasiado grande. Máximo 15MB." }, { status: 400 })
    }

    // Com QR ou número escrito à mão sabe-se já se é repetida, sem gastar uma leitura.
    const knownRef = qr?.documentNumber ?? typedRef
    if (!force && knownRef) {
      const duplicate = await findDuplicate(knownRef, qr?.supplierNif ?? null)
      if (duplicate) return duplicateResponse(knownRef, duplicate)
    }

    const { buffer, mimeType } = await compressInvoiceImage(file)
    const ocrResult = await openAiOcrExtract(buffer, mimeType, qr)

    const invoiceRef = knownRef ?? ocrResult.documentNumber
    if (!force && !knownRef && invoiceRef) {
      const duplicate = await findDuplicate(invoiceRef, ocrResult.supplierNif)
      if (duplicate) return duplicateResponse(invoiceRef, duplicate)
    }

    const date = qr?.documentDate ?? typedDate ?? ocrResult.documentDate
    const invoiceDate = date && !Number.isNaN(Date.parse(date)) ? new Date(date) : null

    const uploadedDoc = await db.uploadedDocument.create({
      data: {
        name: file.name,
        url: "",
        mimeType: file.type,
        size: file.size,
        quoteId: quoteId || null,
        invoiceRef: invoiceRef || null,
        invoiceDate,
        supplierName: ocrResult.supplierName,
        supplierNif: ocrResult.supplierNif,
        documentType: qr?.documentType || ocrResult.documentType,
        totalsMatch: ocrResult.totals.match,
        totalsNote: ocrResult.totals.note,
        image: { create: { mimeType, data: new Uint8Array(buffer) } },
        extractedItems: {
          create: ocrResult.items.map((item) => ({
            description: item.description,
            reference: item.reference,
            quantity: item.quantity,
            unitPrice: item.unitPriceBeforeDiscount,
            supplierDiscountPct: item.supplierDiscountPct,
            purchaseUnitPrice: item.purchaseUnitPrice,
            taxRate: item.taxRate,
            total: item.lineTotalAfterDiscount,
            needsReview: item.needsReview,
            reviewReason: item.reviewReason,
            status: "UNASSIGNED" as const,
          })),
        },
      },
    })

    return NextResponse.json({
      success: true,
      documentId: uploadedDoc.id,
      itemCount: ocrResult.items.length,
      suspectCount: ocrResult.items.filter((item) => item.needsReview).length,
      totalsMatch: ocrResult.totals.match,
      totalsNote: ocrResult.totals.note,
    })
  } catch (error) {
    console.error("OCR error:", error)
    return NextResponse.json({ error: "Erro ao processar fatura" }, { status: 500 })
  }
}
