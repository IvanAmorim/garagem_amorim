// Código QR das faturas portuguesas (Portaria 195/2020): pares "campo:valor"
// separados por "*". Traz os dados do cabeçalho e os totais, não as linhas.

export interface AtQrData {
  supplierNif: string
  documentType: string
  documentNumber: string
  // AAAA-MM-DD
  documentDate: string
  netTotal: number
  taxTotal: number
  grossTotal: number
}

// Bases tributáveis por espaço fiscal (I continente, J Açores, K Madeira):
// 2 isenta, 3 taxa reduzida, 5 intermédia, 7 normal. L é o não sujeito a IVA.
const NET_FIELDS = ["I2", "I3", "I5", "I7", "J2", "J3", "J5", "J7", "K2", "K3", "K5", "K7", "L"]

export function parseAtQr(raw: string | null | undefined): AtQrData | null {
  if (!raw || raw.length > 600) return null
  const fields = new Map<string, string>()
  for (const part of raw.split("*")) {
    const separator = part.indexOf(":")
    if (separator > 0) fields.set(part.slice(0, separator).trim(), part.slice(separator + 1).trim())
  }

  const supplierNif = fields.get("A")
  const documentNumber = fields.get("G")
  const date = fields.get("F")
  const grossTotal = Number(fields.get("O"))
  if (!supplierNif || !documentNumber || !date || !/^\d{8}$/.test(date) || !Number.isFinite(grossTotal)) {
    return null
  }

  const taxTotal = Number(fields.get("N") ?? 0) || 0
  const bases = NET_FIELDS.reduce((sum, field) => sum + (Number(fields.get(field)) || 0), 0)

  return {
    supplierNif,
    documentType: fields.get("D") ?? "",
    documentNumber,
    documentDate: `${date.slice(0, 4)}-${date.slice(4, 6)}-${date.slice(6, 8)}`,
    // Sem bases discriminadas, o total sem IVA é o total menos o imposto.
    netTotal: round(bases > 0 ? bases : grossTotal - taxTotal),
    taxTotal,
    grossTotal,
  }
}

function round(value: number): number {
  return Math.round(value * 100) / 100
}
