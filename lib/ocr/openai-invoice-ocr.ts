import OpenAI from "openai"
import { z } from "zod"
import type { AtQrData } from "./at-qr"
import {
  checkItem,
  checkTotals,
  countProblems,
  parseNum,
  type DocumentTotals,
  type OcrItem,
  type TotalsCheck,
} from "./invoice-checks"

// Criado no primeiro uso: o build não deve depender da chave.
let openaiClient: OpenAI | undefined
function getOpenAI() {
  openaiClient ??= new OpenAI({ apiKey: process.env.OPENAI_API_KEY, timeout: 45_000, maxRetries: 1 })
  return openaiClient
}

const DOCUMENT_TYPES = ["FATURA", "FATURA_RECIBO", "GUIA", "GUIA_SEPARACAO", "GUIA_TRANSPORTE", "OUTRO"] as const

// O modelo devolve o texto das células tal como está impresso; os números são
// convertidos e conferidos em invoice-checks, sem ambiguidade de formato decimal.
const rawItemSchema = z.object({
  description: z.string(),
  reference: z.string().nullable(),
  quantityRaw: z.string(),
  unitPriceRaw: z.string(),
  discountRaw: z.string(),
  taxRateRaw: z.string(),
  lineTotalRaw: z.string(),
})

const rawOcrSchema = z.object({
  supplierName: z.string().nullable(),
  supplierNif: z.string().nullable(),
  documentNumber: z.string().nullable(),
  documentDate: z.string().nullable(),
  documentType: z.enum(DOCUMENT_TYPES),
  netTotalRaw: z.string().nullable(),
  ecoValueRaw: z.string().nullable(),
  grossTotalRaw: z.string().nullable(),
  items: z.array(rawItemSchema),
})

type RawOcr = z.infer<typeof rawOcrSchema>

export type { OcrItem }

export interface InvoiceOcrResult {
  supplierName: string | null
  supplierNif: string | null
  documentNumber: string | null
  documentDate: string | null
  documentType: RawOcr["documentType"]
  items: OcrItem[]
  totals: TotalsCheck
  // Para comparar modelos: quanto custou chegar a este resultado.
  usage: { model: string; readings: number; inputTokens: number; outputTokens: number }
}

// Nas faturas de teste o modelo mais barato leu tudo certo. Quando as contas não
// batem, a segunda leitura é feita por um modelo mais forte.
export const DEFAULT_OCR_MODEL = "gpt-6-luna"
export const DEFAULT_OCR_REVIEW_MODEL = "gpt-6.2-sol"

const PROMPT = `
You are extracting data from a document issued by a Portuguese auto-parts supplier
(fatura, fatura-recibo, guia de separação, guia de transporte or guia de remessa).
Layouts differ between suppliers: identify each column by its meaning, not by position.

Return ONLY the JSON described by the schema.

For every numeric field copy the EXACT text printed in the cell. Do NOT convert,
do NOT remove commas, do NOT do arithmetic. Valid raw values: "1,00", "52,866", "31,72", "40", "0".

LINES — one item per row of the products table, each value from that row only:
  description   ← product description
  reference     ← supplier article code / reference ("Ref", "Artigo", "Código"); null if the row has none
  quantityRaw   ← quantity ("Quant.", "Qtd", "Qt")
  unitPriceRaw  ← unit list price before discount ("Preço Unit.", "Prec Unit.", "P. Unit.", "PVP")
  discountRaw   ← discount PERCENTAGE ("Desc", "Dto", "%"); "0" when the cell is empty
  taxRateRaw    ← VAT rate ("IVA", "Taxa"); "" when the row does not show it
  lineTotalRaw  ← total of the row after discount ("Valor Líq.", "Total", "Valor")

HEADER AND FOOTER:
  documentNumber ← document number, with its series, as printed
  documentDate   ← document date as YYYY-MM-DD
  supplierName   ← company that issued the document (not the attendant, not the customer)
  supplierNif    ← tax number (NIF / contribuinte) of the issuing company, digits only
  netTotalRaw    ← document total after discounts and WITHOUT VAT ("Valor Líquido", "Total Líquido", "Base");
                   never "Valor Ilíquido", which is the amount before discounts; null if not printed
  ecoValueRaw    ← "EcoValor" / "Ecotaxa" amount printed separately in the footer; null if not printed
  grossTotalRaw  ← document total WITH VAT ("Total", "Total a Pagar", "Total Documento"); null if not printed
  documentType   ← GUIA_SEPARACAO, GUIA_TRANSPORTE, GUIA, FATURA_RECIBO or FATURA from the title; OUTRO otherwise

RULES:
  - Include EVERY charged row of the table, including ecovalor / ecotaxa and shipping rows:
    the rows must add up to the document total.
  - Do not include subtotal, total, VAT summary or payment rows as items.
  - Never copy a value from a neighbouring row or column. If a cell is unreadable, return "".
  - discountRaw is a percentage, never a price. unitPriceRaw is never the row total.
`.trim()

const SCHEMA = {
  type: "object",
  additionalProperties: false,
  properties: {
    supplierName: { type: ["string", "null"] },
    supplierNif: { type: ["string", "null"] },
    documentNumber: { type: ["string", "null"] },
    documentDate: { type: ["string", "null"] },
    documentType: { type: "string", enum: [...DOCUMENT_TYPES] },
    netTotalRaw: { type: ["string", "null"] },
    ecoValueRaw: { type: ["string", "null"] },
    grossTotalRaw: { type: ["string", "null"] },
    items: {
      type: "array",
      items: {
        type: "object",
        additionalProperties: false,
        properties: {
          description: { type: "string" },
          reference: { type: ["string", "null"] },
          quantityRaw: { type: "string" },
          unitPriceRaw: { type: "string" },
          discountRaw: { type: "string" },
          taxRateRaw: { type: "string" },
          lineTotalRaw: { type: "string" },
        },
        required: ["description", "reference", "quantityRaw", "unitPriceRaw", "discountRaw", "taxRateRaw", "lineTotalRaw"],
      },
    },
  },
  required: [
    "supplierName",
    "supplierNif",
    "documentNumber",
    "documentDate",
    "documentType",
    "netTotalRaw",
    "ecoValueRaw",
    "grossTotalRaw",
    "items",
  ],
}

interface Usage {
  readings: number
  inputTokens: number
  outputTokens: number
}

async function readDocument(model: string, imageUrl: string, usage: Usage, feedback?: string): Promise<RawOcr> {
  const response = await getOpenAI().responses.create({
    model,
    input: [
      {
        role: "user",
        content: [
          { type: "input_text", text: feedback ? `${PROMPT}\n\n${feedback}` : PROMPT },
          { type: "input_image", image_url: imageUrl, detail: "high" },
        ],
      },
    ],
    text: { format: { type: "json_schema", name: "invoice_ocr", strict: true, schema: SCHEMA } },
  })
  usage.readings += 1
  usage.inputTokens += response.usage?.input_tokens ?? 0
  usage.outputTokens += response.usage?.output_tokens ?? 0
  return rawOcrSchema.parse(JSON.parse(response.output_text))
}

interface Reading {
  raw: RawOcr
  items: OcrItem[]
  totals: TotalsCheck
}

// Com QR os totais são exatos; sem QR (guias de separação) usam-se os que o
// documento imprime no rodapé, se os tiver.
function evaluate(raw: RawOcr, qr: AtQrData | null): Reading {
  const items = raw.items.map(checkItem)
  const expected: DocumentTotals = qr
    ? { netTotal: qr.netTotal, ecoValue: null, grossTotal: qr.grossTotal, source: "QR" }
    : {
        netTotal: parseNum(raw.netTotalRaw),
        ecoValue: parseNum(raw.ecoValueRaw),
        grossTotal: parseNum(raw.grossTotalRaw),
        source: "DOCUMENTO",
      }
  return { raw, items, totals: checkTotals(items, expected) }
}

function describeProblems(reading: Reading): string {
  const lines = reading.items.filter((item) => item.reviewReason).map((item) => `- ${item.reviewReason}`)
  if (reading.totals.note) lines.push(`- ${reading.totals.note}`)
  return [
    "A previous reading of this same image failed these arithmetic checks:",
    ...lines,
    "Read the table again, row by row, paying attention to these rows, to rows that may have been skipped and to values taken from the wrong column.",
  ].join("\n")
}

export async function openAiOcrExtract(
  buffer: Buffer,
  mimeType: string,
  qr: AtQrData | null = null,
  model: string = process.env.OPENAI_OCR_MODEL || DEFAULT_OCR_MODEL,
  reviewModel: string = process.env.OPENAI_OCR_REVIEW_MODEL || DEFAULT_OCR_REVIEW_MODEL
): Promise<InvoiceOcrResult> {
  if (!process.env.OPENAI_API_KEY) {
    throw new Error("OPENAI_API_KEY não configurada")
  }

  const imageUrl = `data:${mimeType};base64,${buffer.toString("base64")}`
  const usage: Usage = { readings: 0, inputTokens: 0, outputTokens: 0 }
  let best = evaluate(await readDocument(model, imageUrl, usage), qr)

  // Segunda leitura só quando as contas não batem, e fica a que tiver menos problemas.
  if (countProblems(best.items, best.totals) > 0) {
    try {
      const second = evaluate(await readDocument(reviewModel, imageUrl, usage, describeProblems(best)), qr)
      if (countProblems(second.items, second.totals) < countProblems(best.items, best.totals)) best = second
    } catch (error) {
      console.error("OCR: segunda leitura falhou, fica a primeira", error)
    }
  }

  return {
    supplierName: best.raw.supplierName,
    supplierNif: qr?.supplierNif ?? best.raw.supplierNif?.replace(/\D/g, "") ?? null,
    documentNumber: qr?.documentNumber ?? best.raw.documentNumber,
    documentDate: qr?.documentDate ?? best.raw.documentDate,
    documentType: best.raw.documentType,
    items: best.items,
    totals: best.totals,
    usage: { model, ...usage },
  }
}
