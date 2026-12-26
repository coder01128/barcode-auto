// Works out what each spreadsheet column is for, so the label starts with
// sensible fields, and formats values for people to read.

export const GENERATED_COL = 'GENERATED_BARCODE'

const QTY_NAMES = ['qty', 'quantity', 'stock', 'units', 'on hand', 'soh']
const ACRONYMS = new Set(['SKU', 'EAN', 'UPC', 'ID', 'RRP', 'GTIN', 'VAT', 'PLU', 'ISBN'])

const words = (h) => String(h).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)
const has = (h, list) => words(h).some((w) => list.includes(w))

export const isImageCol = (h) => /image|photo|picture|thumbnail/i.test(h)

export function findQtyCol(headers) {
  return headers.find((h) => QTY_NAMES.includes(String(h).trim().toLowerCase())) ?? null
}

function first(headers, test) {
  return headers.find(test) ?? null
}

/**
 * { name, price, sku } column names, or null where none is clear.
 * `exclude` holds the barcode column, which is never one of these.
 */
export function detectRoles(headers, exclude = []) {
  const pool = headers.filter((h) => !exclude.includes(h) && !isImageCol(h) && h !== GENERATED_COL)
  const notBarcode = (h) => !has(h, ['barcode', 'ean', 'upc', 'gtin']) && !/bar[\s_-]?code/i.test(h)

  const price = first(pool, (h) => has(h, ['price', 'rrp', 'selling']))
    ?? first(pool, (h) => has(h, ['cost', 'amount', 'retail']) && !has(h, ['qty']))

  const sku = first(pool, (h) => has(h, ['sku']))
    ?? first(pool, (h) => notBarcode(h) && (/item\s*(code|no|number)|product\s*code|article|style\s*(code|no)/i.test(h) || has(h, ['code', 'ref', 'plu'])))

  const name = first(pool, (h) => h !== sku && has(h, ['name', 'title']))
    ?? first(pool, (h) => h !== sku && h !== price && notBarcode(h) && has(h, ['product', 'description', 'item', 'desc']))

  return { name, price, sku }
}

/** Column to make barcodes from: the SKU-like one, else the first filled column. */
export function detectSourceCol(headers, rows) {
  const { sku } = detectRoles(headers)
  if (sku) return sku
  return headers.find((h) => !isImageCol(h) && rows.some((r) => String(r[h] ?? '').trim())) ?? headers[0]
}

/** "PRODUCT NAME" → "Product name", "SKU" stays "SKU". */
export function columnLabel(header) {
  if (header === GENERATED_COL) return 'Barcode'
  const text = String(header).replace(/_/g, ' ').trim()
  if (text !== text.toUpperCase()) return text
  return text
    .split(/\s+/)
    .map((w, i) => (ACRONYMS.has(w) ? w : i === 0 ? w.charAt(0) + w.slice(1).toLowerCase() : w.toLowerCase()))
    .join(' ')
}

/**
 * A price as rand: "149.99" → "R149.99". Values that already carry another
 * currency, or are not numbers, are left as they are.
 */
export function formatPrice(value) {
  const raw = String(value ?? '').trim()
  if (!raw) return raw
  let s = raw.replace(/^R\s*/i, '').replace(/\s/g, '')
  if (/^-?\d+,\d{1,2}$/.test(s)) s = s.replace(',', '.') // 149,99
  else s = s.replace(/,(?=\d{3}(\D|$))/g, '') // 1,234.50
  if (!/^-?\d+(\.\d+)?$/.test(s)) return raw
  const n = Number(s)
  return Number.isFinite(n) ? `R${n.toFixed(2)}` : raw
}

/** Rows as they go on the label: prices shown as rand. Used by preview and PDF alike. */
export function labelRows(rows, priceCol) {
  if (!priceCol) return rows
  return rows.map((r) => ({ ...r, [priceCol]: formatPrice(r[priceCol]) }))
}

/** Barcode digits grouped the way they are printed under the bars. */
export function groupDigits(value, type) {
  const v = String(value ?? '')
  if (!/^\d+$/.test(v)) return v
  if (type === 'ean13' && v.length === 13) return `${v[0]} ${v.slice(1, 7)} ${v.slice(7)}`
  if (type === 'upca' && v.length === 12) return `${v[0]} ${v.slice(1, 6)} ${v.slice(6, 11)} ${v[11]}`
  if (type === 'ean8' && v.length === 8) return `${v.slice(0, 4)} ${v.slice(4)}`
  return v
}

/** Most likely format for barcodes already in a file, from their length. */
export function guessFormat(values) {
  const counts = {}
  values.map((v) => String(v ?? '').trim()).filter(Boolean).forEach((v) => {
    const key = /^\d+$/.test(v) ? String(v.length) : 'text'
    counts[key] = (counts[key] ?? 0) + 1
  })
  const top = Object.entries(counts).sort((a, b) => b[1] - a[1])[0]?.[0]
  return { 13: 'ean13', 12: 'upca', 8: 'ean8', 14: 'itf14' }[top] ?? 'code128'
}
