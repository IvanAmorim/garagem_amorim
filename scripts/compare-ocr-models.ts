// Compara modelos de OCR nas mesmas fotos de faturas, pelo mesmo caminho que a app usa.
//
//   npx tsx --env-file=.env scripts/compare-ocr-models.ts <foto.jpg> [<foto.jpg> ...]
//   OCR_MODELS="gpt-6.2-sol,gpt-6-luna" npx tsx --env-file=.env scripts/compare-ocr-models.ts fotos/*.jpg
//
// Precisa de OPENAI_API_KEY. Não escreve na base de dados.
import { readFileSync } from "node:fs"
import { basename } from "node:path"
import sharp from "sharp"
import { openAiOcrExtract } from "../lib/ocr/openai-invoice-ocr"

// USD por milhão de tokens (entrada, saída), da página de preços da OpenAI em 2026-12-31.
const PRICES: Record<string, [number, number]> = {
  "gpt-6.3-astra": [8, 40],
  "gpt-6.2-sol": [2, 10],
  "gpt-6.1-terra": [1, 5],
  "gpt-6-luna": [0.1, 0.5],
}

const models = (process.env.OCR_MODELS ?? "gpt-6.2-sol,gpt-6.1-terra,gpt-6-luna").split(",").map((m) => m.trim())
const files = process.argv.slice(2)
if (files.length === 0) {
  console.error("Indique pelo menos uma foto de fatura.")
  process.exit(1)
}

const summary: Record<string, { documents: number; clean: number; lines: number; review: number; cost: number; seconds: number; errors: number }> = {}

for (const file of files) {
  // A mesma compressão que o servidor aplica antes de enviar ao modelo.
  const buffer = await sharp(readFileSync(file)).rotate().resize({ width: 2200, withoutEnlargement: true }).jpeg({ quality: 88 }).toBuffer()
  console.log(`\n=== ${basename(file)} ===`)

  for (const model of models) {
    const totals = (summary[model] ??= { documents: 0, clean: 0, lines: 0, review: 0, cost: 0, seconds: 0, errors: 0 })
    const started = Date.now()
    try {
      const result = await openAiOcrExtract(buffer, "image/jpeg", null, model, model)
      const seconds = (Date.now() - started) / 1000
      const [inputPrice, outputPrice] = PRICES[model] ?? [0, 0]
      const cost = (result.usage.inputTokens * inputPrice + result.usage.outputTokens * outputPrice) / 1e6
      const review = result.items.filter((item) => item.needsReview)
      const clean = review.length === 0 && result.totals.match !== false

      totals.documents += 1
      totals.clean += clean ? 1 : 0
      totals.lines += result.items.length
      totals.review += review.length
      totals.cost += cost
      totals.seconds += seconds

      const check = result.totals.match === true ? "contas batem" : result.totals.match === false ? "CONTAS NÃO BATEM" : "sem total para conferir"
      console.log(
        `\n${model}: ${result.items.length} linhas, ${review.length} a rever, ${check} · ${result.usage.readings} leitura(s), ${seconds.toFixed(1)} s, ${cost ? `${cost.toFixed(4)} USD` : "preço desconhecido"}`
      )
      console.log(`  ${result.documentType} ${result.documentNumber ?? "?"} · ${result.documentDate ?? "?"} · ${result.supplierName ?? "?"} (${result.supplierNif ?? "sem NIF"})`)
      for (const item of result.items) {
        console.log(
          `  ${item.needsReview ? "!" : " "} ${String(item.quantity).padStart(5)} × ${item.unitPriceBeforeDiscount.toFixed(3).padStart(9)} −${String(item.supplierDiscountPct).padStart(2)}% = ${item.lineTotalAfterDiscount.toFixed(2).padStart(8)}  ${(item.reference ?? "").padEnd(16)} ${item.description}`
        )
        if (item.reviewReason) console.log(`      ${item.reviewReason}`)
      }
      if (result.totals.note) console.log(`  ${result.totals.note}`)
    } catch (error) {
      totals.errors += 1
      console.log(`\n${model}: ERRO ${error instanceof Error ? error.message.slice(0, 300) : error}`)
    }
  }
}

console.log("\n=== Resumo ===")
console.table(
  Object.fromEntries(
    Object.entries(summary).map(([model, t]) => [
      model,
      {
        "documentos sem nada a rever": `${t.clean}/${t.documents}`,
        "linhas a rever": `${t.review}/${t.lines}`,
        erros: t.errors,
        "USD por documento": t.documents ? (t.cost / t.documents).toFixed(4) : "-",
        "segundos por documento": t.documents ? (t.seconds / t.documents).toFixed(1) : "-",
      },
    ])
  )
)
