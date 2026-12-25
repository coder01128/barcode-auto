// Checks generated numbers and the validation rules. Run with: npm run test:barcodes
//
// Check digits are worked out here separately, so a mistake in the app cannot hide itself.

import { generateAllBarcodes } from '../src/utils/barcodeGenerator.js'
import { canDrawBarcode } from '../src/utils/barcodeRender.js'
import { proposedFixForRow, validateBarcodeData } from '../src/utils/barcodeValidator.js'
import { BARCODE_TYPES } from '../src/utils/barcodeUtils.js'

const COUNT = 1000
const failures = []
const expect = (ok, message) => { if (!ok) failures.push(message) }

// A whole number is valid when its weighted total, from the right 1, 3, 1, 3..., ends in 0
const isValidNumber = (code, length) =>
  code.length === length && /^\d+$/.test(code)
  && [...code].reverse().reduce((sum, d, i) => sum + Number(d) * (i % 2 ? 3 : 1), 0) % 10 === 0

const RULES = {
  code128: (c) => c.length > 0 && [...c].every((ch) => ch.charCodeAt(0) < 128),
  code39: (c) => /^[0-9A-Z \-.$/+%]+$/.test(c),
  ean13: (c) => isValidNumber(c, 13),
  upca: (c) => isValidNumber(c, 12),
}

const rows = Array.from({ length: COUNT }, (_, i) => ({ SKU: i % 2 ? `CRW-TS-${i}` : String(48210 + i * 37) }))
for (const { id, name, canGenerate } of BARCODE_TYPES) {
  if (!canGenerate) continue
  const codes = generateAllBarcodes(rows, 'SKU', id).map((r) => r.GENERATED_BARCODE)
  const valid = codes.filter(RULES[id]).length
  const drawn = codes.filter((c) => canDrawBarcode(c, id)).length
  const unique = new Set(codes).size
  const accepted = validateBarcodeData(codes, id).clean.length
  console.log(`${name}: ${valid} of ${COUNT} valid, ${drawn} can be drawn, ${unique} unique, ${accepted} pass the app's own check`)
  expect([valid, drawn, unique, accepted].every((n) => n === COUNT), `${name}: some generated barcodes are not valid`)
}

// Real numbers must pass, and the same number with a wrong last digit must not
const REAL = {
  ean13: ['4006381333931', '5901234123457'],
  ean8: ['96385074', '73513537'],
  upca: ['036000291452', '012345678905'],
  itf14: ['15400141288763', '00012345678905'],
}
for (const [type, codes] of Object.entries(REAL)) {
  codes.forEach((code) => {
    expect(isValidNumber(code, code.length), `${code} is a bad test number`)
    expect(validateBarcodeData([code], type).clean.length === 1, `${type}: real number ${code} was rejected`)
    expect(canDrawBarcode(code, type), `${type}: real number ${code} cannot be drawn`)
    const wrong = code.slice(0, -1) + ((Number(code.slice(-1)) + 1) % 10)
    const [problem] = validateBarcodeData([wrong], type).blocked
    expect(problem?.proposedFix === code, `${type}: wrong check digit in ${wrong} was not caught`)
  })
  expect(validateBarcodeData(['12345'], type).blocked.length === 1, `${type}: short number was not caught`)
  expect(validateBarcodeData(['12A4567'], type).blocked.length === 1, `${type}: letter was not caught`)
}

// A leading 0 dropped by the spreadsheet is asked about, not guessed
const dropped = '0012345678905'
const { blocked, warned } = validateBarcodeData([dropped], 'itf14')
expect(blocked.length === 0 && warned[0]?.rule === 'LEADING_ZERO', 'itf14: dropped leading 0 was not flagged')
expect(proposedFixForRow(dropped, 'itf14') === '00012345678905', 'itf14: leading 0 was not put back')
expect(validateBarcodeData(['1540014128876'], 'itf14').clean.length === 1, 'itf14: 13 digits without a check digit was rejected')

const names = BARCODE_TYPES.map((t) => t.name)
expect(names.join() === [...names].sort((a, b) => a.localeCompare(b)).join(), 'formats are not in alphabetical order')

if (failures.length > 0) {
  failures.forEach((f) => console.error(`FAILED ${f}`))
  process.exit(1)
}
console.log('All passed.')
