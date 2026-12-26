// Checks the 2D codes: GS1 data, the codes themselves, and where they sit on
// every label size. Run with: npm run test:gs1
//
// The codes are compared square by square with bwip-js's own raw output, a
// separate path from the one the app draws with. Boxes on the label are
// measured from the drawn elements, not taken from the engine's fit check.

import bwipjs from 'bwip-js'
import { jsPDF } from 'jspdf'
import {
  checkAiText, detectDayFirst, detectGs1Columns, digitalLink, elementString, gs1PartsForRow,
  isInStoreGtin, linearForGtin, normalizeDomain, normalizeGtin, parseGs1Date,
} from '../src/utils/gs1.js'
import { encodeMatrix } from '../src/utils/matrixRender.js'
import { generateLayouts, layoutLabel } from '../src/utils/layoutEngine.js'
import { proposedFixForRow, validateBarcodeData } from '../src/utils/barcodeValidator.js'
import { SHEET_PRESETS } from '../src/utils/labelSheet.js'

const failures = []
const expect = (ok, message) => { if (!ok) failures.push(message) }
const EPS = 0.01

// ------------------------------------------------------------------ GTINs

const GTINS = {
  '09506000134352': '09506000134352', // GTIN-14
  '9506000134352': '09506000134352', // GTIN-13
  '036000291452': '00036000291452', // GTIN-12 (UPC-A)
  '96385074': '00000096385074', // GTIN-8
  ' 9506000134352 ': '09506000134352',
}
for (const [input, want] of Object.entries(GTINS)) expect(normalizeGtin(input).gtin === want, `GTIN ${input} → ${normalizeGtin(input).gtin}, wanted ${want}`)
for (const bad of ['9506000134353', '950600013435', 'ABC', '', '123456789']) expect(normalizeGtin(bad).error, `GTIN ${bad} was accepted`)

expect(linearForGtin('09506000134352').type === 'ean13', 'GTIN-13 should dual mark as EAN-13')
expect(linearForGtin('00036000291452').value === '036000291452', 'GTIN-12 should dual mark as UPC-A')
expect(linearForGtin('00000096385074').type === 'ean8', 'GTIN-8 should dual mark as EAN-8')
expect(linearForGtin('15400141288763').type === 'itf14', 'carton GTIN-14 should dual mark as ITF-14')
expect(isInStoreGtin('02012345000027') && !isInStoreGtin('09506000134352'), 'in-store prefix 20 not recognised')

// ------------------------------------------------------------------ dates

const DATES = [
  ['2027-01-31', true, '270131'], ['31/01/2027', true, '270131'], ['01/31/2027', false, '270131'],
  ['31.01.27', true, '270131'], ['270131', true, '270131'], ['20270131', true, '270131'],
  ['31 Jan 2027', true, '270131'], ['Jan 2027', true, '270100'], ['3rd March 2028', true, '280303'],
  ['29/02/2028', true, '280229'],
]
for (const [input, dayFirst, want] of DATES) expect(parseGs1Date(input, dayFirst).yymmdd === want, `date ${input} → ${parseGs1Date(input, dayFirst).yymmdd}, wanted ${want}`)
for (const bad of ['31/13/2027', '29/02/2027', 'soon', '2027-02-30']) expect(parseGs1Date(bad).error, `date ${bad} was accepted`)
expect(detectDayFirst(['31/01/2027', '01/02/2027']) === true, 'day-first column not detected')
expect(detectDayFirst(['01/31/2027']) === false, 'month-first column not detected')
expect(detectDayFirst(['01/02/2027']) === null, 'ambiguous column should be left unsettled')

expect(checkAiText('AB-12/3').text === 'AB-12/3', 'batch AB-12/3 rejected')
expect(checkAiText('AB 12').error && checkAiText('X'.repeat(21)).error, 'bad batch accepted')

const cols = detectGs1Columns(['Product', 'Barcode', 'Batch No', 'Expiry Date', 'Best Before', 'Serial'])
expect(cols.lot === 'Batch No' && cols.expiry === 'Expiry Date' && cols.bestBefore === 'Best Before' && cols.serial === 'Serial', `columns not detected: ${JSON.stringify(cols)}`)

expect(normalizeDomain('shop.example.com/') === 'https://shop.example.com', 'domain not normalised')
expect(normalizeDomain('not a domain') === null, 'bad domain accepted')

// ------------------------------------------------------------------ one row

const ROW = { GTIN: '9506000134352', LOT: 'AB12/3', EXP: '31/01/2027', BB: '', SN: '' }
const GS1 = { lot: 'LOT', expiry: 'EXP', bestBefore: 'BB', serial: 'SN', dayFirst: true }
const { parts } = gs1PartsForRow(ROW, 'GTIN', GS1)
expect(elementString(parts) === '(01)09506000134352(17)270131(10)AB12/3', `element string ${elementString(parts)}`)
expect(digitalLink(parts) === 'https://id.gs1.org/01/09506000134352/10/AB12%2F3?17=270131', `digital link ${digitalLink(parts)}`)
expect(gs1PartsForRow({ ...ROW, EXP: '31/13/2027' }, 'GTIN', GS1).problem?.column === 'EXP', 'bad expiry not reported')

// ------------------------------------------------------------------ validation

expect(validateBarcodeData(['9506000134352', '9506000134352'], 'gs1dm').clean.length === 2, 'same GTIN on two rows (two batches) was blocked')
expect(validateBarcodeData(['9506000134353'], 'gs1qr').blocked[0]?.proposedFix === '9506000134352', 'wrong GTIN check digit not caught')
expect(validateBarcodeData(['36000291452'], 'gs1dm').warned[0]?.rule === 'LEADING_ZERO', 'UPC-A missing its 0 not flagged')
expect(proposedFixForRow('36000291452', 'gs1dm') === '036000291452', 'UPC-A leading 0 not put back')
expect(validateBarcodeData(['123456789'], 'gs1dm').blocked.length === 1, '9-digit GTIN not caught')

// ------------------------------------------------------------------ codes

const CODES = [
  ['gs1datamatrix', '(01)09506000134352'],
  ['gs1datamatrix', '(01)09506000134352(17)270131(10)AB12/3(21)SN0001'],
  ['gs1dlqrcode', 'https://id.gs1.org/01/09506000134352'],
  ['gs1dlqrcode', 'https://id.gs1.org/01/09506000134352/10/AB12%2F3?17=270131'],
  ['gs1dldatamatrix', 'https://id.gs1.org/01/09506000134352/10/AB12%2F3?17=270131'],
]
for (const [kind, text] of CODES) {
  const m = encodeMatrix(kind, text)
  if (m.error) { failures.push(`${kind} ${text}: ${m.error}`); continue }
  const raw = bwipjs.raw({ bcid: kind, text })[0]
  let diff = 0
  for (let y = 0; y < raw.pixy; y++) for (let x = 0; x < raw.pixx; x++) if (Boolean(raw.pixs[y * raw.pixx + x]) !== m.dark[y][x]) diff++
  expect(m.size === raw.pixx && diff === 0, `${kind} ${text}: ${diff} squares differ from bwip-js`)
}
expect(encodeMatrix('gs1datamatrix', '(01)09506000134353').error, 'bad check digit was encoded')

// ------------------------------------------------------------------ on the label

const ROLL_SIZES = [[40, 30], [50, 25], [50, 30], [60, 40], [100, 150], [100, 70]]
const SIZES = [...ROLL_SIZES, ...SHEET_PRESETS.map((p) => [p.label.width, p.label.height])]
const QUIET = { ean13: [11, 7], ean8: [7, 7], itf14: [10, 10], upca: [9, 9] }
const INSET = { ean13: [12, 0], ean8: [0, 0], itf14: [0, 0], upca: [8, 8] }
const ROWS = [
  { NAME: 'Rooibos Tea 80 Bags', PRICE: 'R49.99', SKU: 'TEA-080', GTIN: '9506000134352', LOT: 'AB12/3', EXP: '31/01/2027', SN: 'SN0001' },
  { NAME: 'Rooibos Tea 40 Bags', PRICE: 'R29.99', SKU: 'TEA-040', GTIN: '036000291452', LOT: 'L2', EXP: '', SN: '' },
]
const doc = new jsPDF({ unit: 'mm' })
function box(el) {
  if (el.type === 'matrix') return { name: `${el.kind} with its border`, l: el.outer.x, r: el.outer.x + el.outer.width, t: el.outer.y, b: el.outer.y + el.outer.height }
  if (el.type === 'barcode') return { name: el.barcodeType, l: el.x, r: el.x + el.width, t: el.y, b: el.y + el.height }
  const em = el.fontSize * (25.4 / 72)
  doc.setFont('helvetica', el.fontWeight)
  const width = doc.getStringUnitWidth(el.text, { doKerning: false }) * em
  return { name: `"${el.text}"`, l: el.x, r: el.x + width, t: el.y - 0.74 * em, b: el.y + 0.21 * em }
}

let checked = 0
const tooSmall = []
for (const [w, h] of SIZES) {
  for (const format of ['gs1dm', 'gs1qr']) {
    for (const dual of [false, true]) {
      for (const extra of [false, true]) {
        const gs1 = { ...(extra ? { lot: 'LOT', expiry: 'EXP', serial: 'SN' } : {}), dayFirst: true, dual }
        const layouts = generateLayouts({
          fields: ['GTIN', 'NAME', 'PRICE', 'SKU'], barcodeCol: 'GTIN', barcodeType: format,
          columnStyles: { PRICE: { isLarge: true, isBold: true } }, rows: ROWS,
          roles: { name: 'NAME', price: 'PRICE', sku: 'SKU' }, dimensions: { width: w, height: h }, gs1,
        })
        for (const layout of layouts) {
          const name = `${w}x${h} ${layout.id} ${format}${dual ? ' + 1D' : ''}${extra ? ' + batch/expiry/serial' : ''}`
          checked++
          if (!layout.fits) {
            if (!layout.codeProblem && !layout.removeFields?.length) failures.push(`${name}: does not fit but says nothing`)
            tooSmall.push(`${name}: ${layout.codeProblem ?? `remove ${layout.removeFields.join(', ')}`}`)
            continue
          }
          for (const row of ROWS) {
            const elements = layoutLabel(layout, row)
            const boxes = elements.map(box)
            // NaN would slip past every comparison below, so check for it first
            boxes.forEach((a) => {
              if (![a.l, a.r, a.t, a.b].every(Number.isFinite)) failures.push(`${name}: ${a.name} has no position`)
            })
            boxes.forEach((a, i) => {
              if (a.l < -EPS || a.t < -EPS || a.r > w + EPS || a.b > h + EPS) failures.push(`${name}: ${a.name} is outside the label`)
              boxes.slice(i + 1).forEach((b) => {
                if (a.l < b.r - EPS && b.l < a.r - EPS && a.t < b.b - EPS && b.t < a.b - EPS) failures.push(`${name}: ${a.name} overlaps ${b.name}`)
              })
            })
            const m = elements.find((el) => el.type === 'matrix')
            if (!m) { failures.push(`${name}: 2D code is missing`); continue }
            if (m.module < 0.25 - EPS || Math.abs(m.module / 0.125 - Math.round(m.module / 0.125)) > 1e-6) failures.push(`${name}: squares are ${m.module} mm`)
            const bars = elements.find((el) => el.type === 'barcode')
            if (dual !== Boolean(bars)) failures.push(`${name}: 1D barcode ${dual ? 'missing' : 'should not be there'}`)
            if (bars) {
              const type = bars.barcodeType
              const left = bars.x / bars.module + 8 / 3 + INSET[type][0]
              const right = (m.outer.x - bars.x - bars.width) / bars.module + 8 / 3 + INSET[type][1]
              if (left < QUIET[type][0] - EPS || right < QUIET[type][1] - EPS) failures.push(`${name}: 1D quiet zone too small`)
              if (bars.module < 0.264 - EPS) failures.push(`${name}: 1D bars ${bars.module.toFixed(3)} mm`)
              if (bars.value !== linearForGtin(normalizeGtin(row.GTIN).gtin).value) failures.push(`${name}: 1D holds the wrong number`)
            }
            // The code holds this row's data
            const p = gs1PartsForRow(row, 'GTIN', layout.gs1).parts
            const want = m.kind === 'gs1datamatrix' ? elementString(p) : digitalLink(p)
            const again = encodeMatrix(m.kind, want)
            if (again.dark !== m.dark) failures.push(`${name}: code does not hold this row's data`)
          }
        }
      }
    }
  }
}

console.log(`Checked ${checked} 2D layouts.`)
console.log(`Too small, with a message saying why: ${tooSmall.length}`)
tooSmall.forEach((t) => console.log(`  ${t}`))
if (failures.length > 0) {
  console.error(`\n${failures.length} FAILED`)
  failures.slice(0, 40).forEach((f) => console.error(`  ${f}`))
  process.exit(1)
}
console.log('All passed.')
