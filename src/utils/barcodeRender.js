// One barcode renderer for the PDF and the on-screen previews.
//
// Every size is worked out in mm first, then drawn on a canvas with exactly the
// same proportions, so the image is never stretched when it is placed.

import JsBarcode from 'jsbarcode'

const FORMATS = {
  ean13: 'EAN13',
  ean8: 'EAN8',
  itf14: 'ITF14',
  upca: 'UPC', // JsBarcode has no "UPC-A" - it throws
  code128: 'CODE128',
  code39: 'CODE39',
}

// White space the scanner needs on each side, in narrow-bar widths. EAN-13
// needs 11 left and 7 right, but its leading digit already uses 12 on the left.
const QUIET_MODULES = { ean13: 7, ean8: 7, upca: 9, itf14: 10, code128: 10, code39: 10 }

// Widest allowed narrow bar, in mm
const MAX_MODULE_MM = { ean13: 0.66, ean8: 0.66, upca: 0.66, itf14: 1, code128: 1, code39: 1 }

const SIDE_MARGIN_MODULES = 8 / 3
const DIGIT_WIDTH_EM = 0.62 // monospace digit width, rounded up

// Drawn with guard bars that run down between the digits
const isRetail = (type) => type === 'ean13' || type === 'ean8' || type === 'upca'

function encodableValue(value, type) {
  const str = String(value ?? '')
  // Stray spaces can never be part of a digits-only number
  return isRetail(type) || type === 'itf14' ? str.trim() : str
}

/** Bar counts for a value, or null if the format cannot encode it. */
function encode(value, type) {
  if (!value) return null
  const target = {}
  try {
    JsBarcode(target, value, { format: FORMATS[type] || 'CODE128', displayValue: true })
  } catch {
    return null
  }
  const parts = target.encodings
  const total = parts.reduce((sum, p) => sum + p.data.length, 0)
  const all = parts.map((p) => p.data).join('')
  return { total, bars: all.lastIndexOf('1') - all.indexOf('1') + 1 }
}

/** Can this value be drawn as this type of barcode? */
export function canDrawBarcode(value, type) {
  return encode(encodableValue(value, type), type) !== null
}

/** Widest a barcode image of this type can get inside `boxWidth` mm. */
export function maxBarcodeWidth(type, boxWidth) {
  const modules = { ean13: 107, ean8: 67, upca: 111, itf14: 135 }[type]
  if (!modules) return boxWidth
  return Math.min(boxWidth, MAX_MODULE_MM[type] * (modules + 2 * SIDE_MARGIN_MODULES))
}

/** White space a format needs either side, in narrow-bar widths, beyond its own image margin. */
export const extraQuiet = (type) => Math.max(0, (QUIET_MODULES[type] ?? 10) - SIDE_MARGIN_MODULES)

/**
 * Size and centre one barcode.
 * @returns {object|null} null when the value cannot be encoded
 */
export function layoutBarcode({ value, type, y, height, boxWidth, labelWidth, x }) {
  const text = encodableValue(value, type)
  const code = encode(text, type)
  if (!code) return null

  const imageModules = code.total + 2 * SIDE_MARGIN_MODULES
  const quiet = QUIET_MODULES[type] ?? 10
  const module = Math.min(
    boxWidth / imageModules,
    MAX_MODULE_MM[type] ?? 1,
    labelWidth / ((isRetail(type) ? code.bars : code.total) + 2 * quiet),
  )
  const width = module * imageModules

  // Vertical split between bars, digits and margins
  const digitUnits = isRetail(type) ? 30 : 40
  const unit = height / (height * 6 + digitUnits + 24)
  const margin = 8 * unit
  const digits = Math.min(
    digitUnits * unit,
    isRetail(type) ? module * 10 : (code.bars * module) / (text.length * DIGIT_WIDTH_EM),
  )

  return {
    type: 'barcode',
    value: text,
    barcodeType: type,
    // Centred on the label, unless the caller gives a left edge (dual marking)
    x: x ?? (labelWidth - width) / 2,
    y,
    width,
    height,
    module,
    margin,
    digits,
    bars: height - digits - 3 * margin,
  }
}

/** Draw a barcode produced by layoutBarcode. Browser only. */
export function renderBarcode(el) {
  const modulePx = Math.max(3, Math.round(el.module * 6))
  const px = (mm) => Math.round((mm * modulePx) / el.module)
  const side = Math.round(SIDE_MARGIN_MODULES * modulePx)
  const canvas = document.createElement('canvas')
  JsBarcode(canvas, el.value, {
    format: FORMATS[el.barcodeType] || 'CODE128',
    width: modulePx,
    height: px(el.bars),
    displayValue: true,
    fontSize: px(el.digits),
    textMargin: px(el.margin),
    marginTop: px(el.margin),
    marginBottom: px(el.margin),
    marginLeft: side,
    marginRight: side,
    background: '#ffffff',
    lineColor: '#000000',
  })
  return canvas.toDataURL('image/png')
}
