// Contas feitas sobre o que o modelo leu. O modelo só copia o texto das células;
// aqui converte-se para números e confere-se se as contas do documento batem.

export interface RawOcrItem {
  description: string
  reference: string | null
  quantityRaw: string
  unitPriceRaw: string
  discountRaw: string
  taxRateRaw: string
  lineTotalRaw: string
}

export interface OcrItem {
  description: string
  reference: string | null
  quantity: number
  unitPriceBeforeDiscount: number
  supplierDiscountPct: number
  purchaseUnitPrice: number
  taxRate: number
  lineTotalBeforeDiscount: number
  lineTotalAfterDiscount: number
  needsReview: boolean
  reviewReason: string | null
}

/**
 * Número em formato português. "1,00" → 1 | "52,866" → 52.866 | "1.234,56" → 1234.56.
 * Devolve null quando não há número: um valor em falta não pode passar por zero.
 */
export function parseNum(raw: string | null | undefined): number | null {
  const text = (raw ?? "").replace(/[€%\s]/g, "")
  if (text === "" || text === "-") return null
  const normalized = text.includes(",") ? text.replace(/\./g, "").replace(",", ".") : text
  const value = Number(normalized)
  return Number.isFinite(value) ? value : null
}

const money = (value: number) => value.toFixed(2).replace(".", ",")

export function checkItem(raw: RawOcrItem, index: number): OcrItem {
  const reasons: string[] = []

  const quantity = parseNum(raw.quantityRaw) ?? 0
  const unitPriceBeforeDiscount = parseNum(raw.unitPriceRaw) ?? 0
  const supplierDiscountPct = parseNum(raw.discountRaw) ?? 0
  const taxRate = parseNum(raw.taxRateRaw) ?? 23
  const lineTotal = parseNum(raw.lineTotalRaw)

  const expectedTotal = quantity * unitPriceBeforeDiscount * (1 - supplierDiscountPct / 100)
  const lineTotalAfterDiscount = lineTotal ?? expectedTotal

  if (quantity <= 0) reasons.push(`Quantidade não lida ("${raw.quantityRaw}")`)
  if (unitPriceBeforeDiscount <= 0) reasons.push(`Preço unitário não lido ("${raw.unitPriceRaw}")`)
  if (supplierDiscountPct < 0 || supplierDiscountPct > 100) {
    reasons.push(`Desconto ${supplierDiscountPct}% impossível: pode ter sido lido da coluna errada`)
  }
  if (lineTotal === null) {
    reasons.push("Total da linha não lido: calculado a partir da quantidade e do preço")
  } else if (quantity > 0 && unitPriceBeforeDiscount > 0) {
    // Arredondamentos do fornecedor: um cêntimo por unidade, no mínimo dois.
    const tolerance = Math.max(0.02, quantity * 0.01)
    if (Math.abs(lineTotal - expectedTotal) > tolerance) {
      reasons.push(
        `Contas não batem: ${quantity} × ${money(unitPriceBeforeDiscount)}` +
          (supplierDiscountPct ? ` − ${supplierDiscountPct}%` : "") +
          ` = ${money(expectedTotal)}, mas a linha diz ${money(lineTotal)}`
      )
    }
  }

  return {
    description: raw.description,
    reference: raw.reference,
    quantity,
    unitPriceBeforeDiscount,
    supplierDiscountPct,
    // O total da linha é a célula mais fiável: o custo unitário sai dele.
    purchaseUnitPrice: quantity > 0 ? lineTotalAfterDiscount / quantity : unitPriceBeforeDiscount,
    taxRate,
    lineTotalBeforeDiscount: quantity * unitPriceBeforeDiscount,
    lineTotalAfterDiscount,
    needsReview: reasons.length > 0,
    reviewReason: reasons.length > 0 ? `[linha ${index + 1}] ${reasons.join(" | ")}` : null,
  }
}

export interface DocumentTotals {
  netTotal: number | null
  // Alguns fornecedores imprimem o ecovalor à parte do valor líquido da mercadoria,
  // embora ele venha como linha na tabela.
  ecoValue: number | null
  grossTotal: number | null
  // De onde vieram: o QR é exato, o que o OCR leu do rodapé pode estar errado.
  source: "QR" | "DOCUMENTO"
}

export interface TotalsCheck {
  // null: o documento não tem totais com que comparar.
  match: boolean | null
  note: string | null
}

// A soma das linhas tem de dar o total do documento (sem IVA ou, em documentos
// com preços finais, com IVA). Se não der, falta uma linha ou há um valor errado.
export function checkTotals(items: OcrItem[], totals: DocumentTotals | null): TotalsCheck {
  const netWithEco = totals?.netTotal != null && totals.ecoValue ? totals.netTotal + totals.ecoValue : null
  const expected = [netWithEco, totals?.netTotal, totals?.grossTotal].filter(
    (value): value is number => value != null && value > 0
  )
  if (!totals || expected.length === 0) return { match: null, note: null }

  const sum = items.reduce((total, item) => total + item.lineTotalAfterDiscount, 0)
  const tolerance = Math.max(0.05, items.length * 0.01)
  if (expected.some((value) => Math.abs(value - sum) <= tolerance)) return { match: true, note: null }

  const origin = totals.source === "QR" ? "código QR" : "rodapé do documento"
  return {
    match: false,
    note: `A soma das linhas (${money(sum)} €) não bate com o total do ${origin} (${money(expected[0])} €): pode faltar uma linha ou haver um valor mal lido.`,
  }
}

// Quantas coisas ficaram por confirmar: serve para escolher a melhor de duas leituras.
export function countProblems(items: OcrItem[], check: TotalsCheck): number {
  return items.filter((item) => item.needsReview).length + (check.match === false ? 1 : 0)
}
