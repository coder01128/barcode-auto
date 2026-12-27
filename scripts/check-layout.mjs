// Checks every preset label size x layout x field count for overlaps and for
// anything outside the label. Run with: npm run test:layout
//
// Boxes are measured here from the drawn elements, not taken from the engine's
// own fit check. "Does not fit" warnings pass, but are listed at the end.

import { jsPDF } from 'jspdf'
import { generateLayouts, layoutLabel } from '../src/utils/layoutEngine.js'
import { A4, SHEET_PRESETS, sheetProblem, sheetsNeeded, stickerPosition, stickersPerSheet } from '../src/utils/labelSheet.js'

const ROLL_SIZES = [[40, 30], [50, 25], [50, 30], [60, 40], [100, 150], [100, 70]]
const SIZES = [...ROLL_SIZES, ...SHEET_PRESETS.map((p) => [p.label.width, p.label.height])]
const FIELD_COUNTS = [3, 4, 5, 6, 8]
const COLUMNS = ['PRODUCT NAME', 'SKU', 'SIZE', 'COLOUR', 'RETAIL PRICE', 'BRAND', 'SUPPLIER', 'BIN']
const LONG_NAME = 'Ladies Slim Fit Stretch Denim Jacket Dark Blu'
const BARCODES = {
  ean13: ['6001234567899', '6002345678900'],
  ean8: ['96385074', '65833254'],
  upca: ['036000291452', '012345678905'],
  itf14: ['16001234567896', '06001234567899'],
  code128: ['CRW-TS-001', 'A1'],
  code39: ['CRW-TS-001', 'A1'],
}
const QUIET = { ean13: [11, 7], ean8: [7, 7], itf14: [10, 10], upca: [9, 9], code128: [10, 10], code39: [10, 10] }
// White or digit-only modules inside the image, left of the first bar / right of the last
const INSET = { ean13: [12, 0], ean8: [0, 0], itf14: [0, 0], upca: [8, 8], code128: [0, 0], code39: [0, 0] }
const EPS = 0.01

const short = { 'PRODUCT NAME': 'Crew T-Shirt', SKU: 'CRW-TS-001', SIZE: 'M', COLOUR: 'White', 'RETAIL PRICE': '149.99', BRAND: 'Acme', SUPPLIER: 'Cape Tex', BIN: 'A-12' }
const VALUES = {
  short: [short, { ...short, 'PRODUCT NAME': 'Canvas Shoe', COLOUR: 'Black' }],
  'long name': [{ ...short, 'PRODUCT NAME': LONG_NAME }, short],
  'all long': [Object.fromEntries(COLUMNS.map((c) => [c, LONG_NAME])), short],
}
const STYLES = {
  plain: {},
  'large + bold': { 'RETAIL PRICE': { isLarge: true, isBold: true }, SIZE: { isLarge: true } },
}

const ROLE_COLUMNS = { name: 'PRODUCT NAME', price: 'RETAIL PRICE', sku: 'SKU' }
// 'reordered': the person dragged the fields into reverse order
const ROLES = { none: undefined, roles: ROLE_COLUMNS, reordered: ROLE_COLUMNS }

const doc = new jsPDF({ unit: 'mm' })
function box(el) {
  if (el.type === 'barcode') return { name: 'barcode', l: el.x, r: el.x + el.width, t: el.y, b: el.y + el.height }
  const em = el.fontSize * (25.4 / 72)
  doc.setFont('helvetica', el.fontWeight)
  const width = doc.getStringUnitWidth(el.text, { doKerning: false }) * em
  // Helvetica capital height and descender depth
  return { name: `${el.column} "${el.text}"`, l: el.x, r: el.x + width, t: el.y - 0.74 * em, b: el.y + 0.21 * em }
}

const squash = (s) => String(s).replace(/\s+/g, '')
const failures = []
const warnings = []
let checked = 0

function check(name, layout, row, [w, h]) {
  const fail = (msg) => failures.push(`${name}: ${msg}`)
  const elements = layoutLabel(layout, row)
  const boxes = elements.map(box)
  boxes.forEach((a, i) => {
    if (a.l < -EPS || a.t < -EPS || a.r > w + EPS || a.b > h + EPS) fail(`${a.name} is outside the label`)
    boxes.slice(i + 1).forEach((b) => {
      if (a.l < b.r - EPS && b.l < a.r - EPS && a.t < b.b - EPS && b.t < a.b - EPS) fail(`${a.name} overlaps ${b.name}`)
    })
  })

  layout.fields.forEach(({ column, scale }) => {
    const parts = elements.filter((el) => el.type === 'text' && el.column === column)
    if (squash(parts.map((p) => p.text).join('')) !== squash(row[column])) fail(`${column} text is missing or cut`)
    if (parts.some((p) => p.fontSize < 5 - EPS)) fail(`${column} is below 5pt`)
    if (parts.some((p) => Math.abs(p.fontSize - layout.sizes.font * scale) > EPS)) fail(`${column} is the wrong size`)
  })

  const bc = elements.find((el) => el.type === 'barcode')
  if (!bc) return fail('barcode is missing')
  const type = bc.barcodeType
  if (bc.height < 8 - EPS) fail(`barcode is ${bc.height.toFixed(2)}mm high`)
  if (['ean13', 'ean8', 'upca'].includes(type) && bc.module > 0.66 + EPS) fail('bars are wider than 0.66mm')
  const left = bc.x / bc.module + 8 / 3 + INSET[type][0]
  const right = (w - bc.x - bc.width) / bc.module + 8 / 3 + INSET[type][1]
  if (left < QUIET[type][0] - EPS || right < QUIET[type][1] - EPS) fail('quiet zone is too small')
}

for (const size of SIZES) {
  for (const count of FIELD_COUNTS) {
    for (const [valueName, values] of Object.entries(VALUES)) {
      for (const [styleName, columnStyles] of Object.entries(STYLES)) {
        for (const [barcodeType, codes] of Object.entries(BARCODES)) {
         for (const [roleName, roles] of Object.entries(ROLES)) {
          const rows = values.map((v, i) => ({ ...v, BARCODE: codes[i] }))
          const layouts = generateLayouts({
            fields: [...COLUMNS.slice(0, count), 'BARCODE'],
            barcodeCol: 'BARCODE', barcodeType, columnStyles, rows, roles,
            fieldOrder: roleName === 'reordered' ? COLUMNS.slice(0, count).reverse() : undefined,
            dimensions: { width: size[0], height: size[1] },
          })
          for (const layout of layouts) {
            const name = `${size.join('x')} ${layout.id} ${count} fields, ${valueName}, ${styleName}, ${barcodeType}, ${roleName}`
            checked++
            if (layout.fits) {
              rows.forEach((row) => check(name, layout, row, size))
              continue
            }
            if (!layout.removeFields?.length) failures.push(`${name}: warning names no fields`)
            if (barcodeType === 'ean13' && !roles) warnings.push(`${name}: remove ${layout.removeFields?.join(', ')}`)
          }
         }
        }
      }
    }
  }
}

// A4 sheets: every sticker on the page, none overlapping
for (const { label, sheet } of SHEET_PRESETS) {
  const name = `A4 sheet ${sheet.columns}x${sheet.rows}`
  const problem = sheetProblem(label, { ...sheet, startAt: 1 })
  if (problem) failures.push(`${name}: ${problem}`)
  const total = stickersPerSheet(sheet)
  const spots = Array.from({ length: total }, (_, slot) => stickerPosition(label, sheet, slot))
  spots.forEach((a, i) => {
    if (a.x < 0 || a.y < 0 || a.x + label.width > A4.width + EPS || a.y + label.height > A4.height + EPS) failures.push(`${name}: sticker ${i + 1} is off the page`)
    spots.slice(i + 1).forEach((b) => {
      if (Math.abs(a.x - b.x) < label.width - EPS && Math.abs(a.y - b.y) < label.height - EPS) failures.push(`${name}: stickers overlap`)
    })
  })
  const pages = [[1, total, 1], [1, total + 1, 2], [total, 1, 1], [total, 2, 2]]
  pages.forEach(([startAt, count, want]) => {
    if (sheetsNeeded({ ...sheet, startAt }, count) !== want) failures.push(`${name}: wrong page count from sticker ${startAt}`)
  })
}

console.log(`Checked ${checked} layouts.`)
console.log(`"Does not fit" warnings (EAN-13 only shown): ${warnings.length}`)
warnings.forEach((w) => console.log(`  ${w}`))
if (failures.length > 0) {
  console.error(`\n${failures.length} FAILED`)
  failures.slice(0, 40).forEach((f) => console.error(`  ${f}`))
  process.exit(1)
}
console.log('All passed.')
