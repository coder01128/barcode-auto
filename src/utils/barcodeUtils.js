/* In alphabetical order, which is how the dropdowns show them.
   canGenerate is off where the numbers must come from GS1, so the app never invents them. */
export const BARCODE_TYPES = [
  { id: 'code128', name: 'Code 128', description: 'your own stock codes', canGenerate: true },
  { id: 'code39', name: 'Code 39', description: 'capital letters and numbers, older systems', canGenerate: true },
  { id: 'ean13', name: 'EAN-13', description: 'shop products, 13 digits', canGenerate: true },
  { id: 'ean8', name: 'EAN-8', description: 'very small packs, 8 digits', canGenerate: false },
  { id: 'gs1dm', name: 'GS1 DataMatrix', description: '2D square: product number plus batch and dates', canGenerate: false, twoD: true },
  { id: 'gs1qr', name: 'GS1 Digital Link QR', description: '2D: scans at tills, opens a web page on phones', canGenerate: false, twoD: true },
  { id: 'itf14', name: 'ITF-14', description: 'cartons and outer boxes, 14 digits', canGenerate: false },
  { id: 'upca', name: 'UPC-A', description: 'US and Canadian products, 12 digits', canGenerate: true },
]

export const barcodeTypeLabel = (type) => `${type.name} (${type.description})`

export function suggestBarcodeFormat(digitCount) {
  if (digitCount === 13) return 'ean13'
  if (digitCount === 12) return 'upca'
  return 'code128'
}

/** 2D types: GS1 DataMatrix and GS1 Digital Link QR. They carry a GTIN and optional batch and dates. */
export const isTwoD = (id) => id === 'gs1dm' || id === 'gs1qr'

export const barcodeTypeName = (id) => BARCODE_TYPES.find((t) => t.id === id)?.name ?? id

/** Made barcodes in these types use a number range set aside for in-store use */
export const IN_STORE_PREFIX = { ean13: 'in-store prefix 20', upca: 'in-store prefix 2' }

/** "EAN-13 · in-store prefix 20" */
export function barcodeSummary(mode, format) {
  if (mode === 'generate' && IN_STORE_PREFIX[format]) return `${barcodeTypeName(format)} · ${IN_STORE_PREFIX[format]}`
  return barcodeTypeName(format)
}
