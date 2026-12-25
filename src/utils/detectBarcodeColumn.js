/* Works out which column holds the barcode numbers, so people are not asked.
   Returns null when it is not clear, and the screen then asks instead. */

const NAME_WORDS = ['barcode', 'barcodes', 'ean', 'ean13', 'ean8', 'upc', 'upca', 'gtin', 'gtin13', 'gtin12', 'gtin14']
// "Barcode type" or "Barcode image" is about barcodes but does not hold the number
const NOT_THE_NUMBER = ['image', 'type', 'format', 'status', 'qty', 'quantity', 'date']
const RETAIL_LENGTHS = [8, 12, 13, 14]

function words(header) {
  return header.toLowerCase().replace(/bar[\s_-]?code/g, ' barcode ').split(/[^a-z0-9]+/).filter(Boolean)
}

function filledValues(rows, header) {
  return rows.map((r) => String(r[header] ?? '').trim()).filter(Boolean)
}

function looksLikeRetailBarcodes(rows, header) {
  const values = filledValues(rows, header)
  if (values.length === 0) return false
  const hits = values.filter((v) => /^\d+$/.test(v) && RETAIL_LENGTHS.includes(v.length)).length
  return hits / values.length >= 0.6
}

const onlyOne = (list) => (list.length === 1 ? list[0] : null)

export function detectBarcodeColumn(headers, rows) {
  const candidates = headers.filter((h) => {
    const w = words(h)
    return !w.some((x) => NOT_THE_NUMBER.includes(x)) && filledValues(rows, h).length > 0
  })

  const named = candidates.filter((h) => words(h).some((x) => NAME_WORDS.includes(x)))
  if (named.length === 1) return named[0]

  const pool = named.length > 1 ? named : candidates
  return onlyOne(pool.filter((h) => looksLikeRetailBarcodes(rows, h)))
}
