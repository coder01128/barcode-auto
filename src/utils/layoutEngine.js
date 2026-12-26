// The only place label positions are worked out. LayoutPicker, LabelPreview and
// pdfGenerator all draw what layoutLabel() returns, so they cannot disagree.
//
//   generateLayouts()  looks at every row and picks one set of sizes for the job
//   layoutLabel()      places one row's text and barcode using those sizes

import { jsPDF } from 'jspdf'
import { canDrawBarcode, layoutBarcode, maxBarcodeWidth } from './barcodeRender.js'

export const PT_TO_MM = 0.3528

const SAFE = 3 // margin kept clear on every edge, mm
const BARCODE_GAP = 1 // between barcode and text, mm
const COLUMN_GAP = 2 // between two text columns, mm
const MIN_FONT = 5 // pt
const MIN_BARCODE_H = 8 // mm
const LARGE_SCALE = 1.4
const EPS = 0.001

// Helvetica line box, in em. Lines stacked at LINE never touch, accents included.
const ASCENT = 0.93
const DESCENT = 0.22
const LINE = ASCENT + DESCENT

// Wrap text only when that lets the font be clearly bigger than on one line
const SINGLE_LINE_PREFERENCE = 0.75

const LAYOUT_TEMPLATES = [
  {
    id: 'stacked',
    name: 'Stacked',
    description: 'Barcode bottom, text stacked above',
    align: 'left',
  },
  {
    id: 'compact',
    name: 'Compact',
    description: 'Minimal: barcode + 2 key fields',
    align: 'left',
    maxFields: 2,
  },
  {
    id: 'price-tag',
    name: 'Price Tag',
    description: 'Barcode top, price prominent, details below',
    align: 'center',
    barcodeOnTop: true,
  },
]

// ---------------------------------------------------------------- text widths

let measuringDoc = null

/** Text width in em. Kerning is off because jsPDF does not print it. */
function textWidth(text, bold) {
  measuringDoc ??= new jsPDF()
  measuringDoc.setFont('helvetica', bold ? 'bold' : 'normal')
  return measuringDoc.getStringUnitWidth(text, { doKerning: false })
}

function measureCell(value, bold) {
  const paragraphs = String(value ?? '').split(/\r\n|\r|\n/).map((p) => p.trim()).filter(Boolean)
  return {
    bold,
    space: textWidth(' ', bold),
    paragraphs: paragraphs.map((text) => ({
      text,
      width: textWidth(text, bold),
      words: text.split(/\s+/).map((word) => ({ text: word, width: textWidth(word, bold) })),
    })),
  }
}

/** Wrap to maxWidth (em). A word is only split if it cannot fit a line by itself. */
function wrapCell(cell, maxWidth) {
  const lines = []
  for (const p of cell.paragraphs) {
    if (p.width <= maxWidth + EPS) {
      lines.push({ text: p.text, width: p.width })
      continue
    }
    let line = null
    for (const word of p.words) {
      if (line && line.width + cell.space + word.width <= maxWidth + EPS) {
        line.text += ` ${word.text}`
        line.width += cell.space + word.width
        continue
      }
      if (line) lines.push(line)
      line = { text: word.text, width: word.width }
      if (word.width > maxWidth + EPS) {
        line = { text: '', width: 0 }
        for (const ch of word.text) {
          const w = textWidth(ch, cell.bold)
          if (line.text && line.width + w > maxWidth + EPS) {
            lines.push(line)
            line = { text: '', width: 0 }
          }
          line.text += ch
          line.width += w
        }
      }
    }
    if (line) lines.push(line)
  }
  return lines
}

const isSingleLine = (cell, maxWidth) =>
  cell.paragraphs.length === 0 || (cell.paragraphs.length === 1 && cell.paragraphs[0].width <= maxWidth + EPS)

const hasSplitWord = (cell, maxWidth) =>
  cell.paragraphs.some((p) => p.words.some((w) => w.width > maxWidth + EPS))

function makeFields(columns, columnStyles) {
  return columns.map((column) => ({
    column,
    bold: Boolean(columnStyles?.[column]?.isBold),
    scale: columnStyles?.[column]?.isLarge ? LARGE_SCALE : 1,
  }))
}

// ------------------------------------------------------------ choosing sizes

function baseSizes(dims) {
  return {
    barcodeH: Math.max(6, Math.min((dims.height - SAFE * 2) * 0.45, 18)),
    font: 7 * (dims.height / 30),
  }
}

/**
 * Small labels keep the positions they have always had whenever everything
 * already fits, so rolls printed before and after this version match.
 */
function solveSmallLabel(template, fields, cellRows, dims) {
  if (dims.height > 30 || fields.some((f) => f.scale !== 1)) return null
  const { barcodeH, font: baseFont } = baseSizes(dims)
  if (barcodeH < MIN_BARCODE_H) return null

  const barcodeY = template.barcodeOnTop ? SAFE + 1 : dims.height - SAFE - barcodeH
  const textTop = template.barcodeOnTop ? barcodeY + barcodeH + 1 : SAFE
  const textBottom = template.barcodeOnTop ? dims.height - SAFE : barcodeY
  const available = template.barcodeOnTop ? textBottom - textTop : textBottom - textTop - 1

  const pitchFor = (f) => Math.max(f * PT_TO_MM * 1.3, 3.5)
  let font = baseFont
  while (font > MIN_FONT && (fields.length - 1) * pitchFor(font) + font * PT_TO_MM > available) {
    font = Math.max(font - 0.5, MIN_FONT)
  }
  const pitch = Math.round(pitchFor(font) * 10) / 10
  font = Math.round(font * 10) / 10

  const em = font * PT_TO_MM
  const maxWidth = (dims.width - SAFE * 2) / em
  const fits = cellRows.every((cells) => {
    let bottom = -Infinity
    return cells.every((cell, i) => {
      const count = wrapCell(cell, maxWidth).length
      if (count === 0) return true
      const baseline = textTop + i * pitch + font * 0.35
      if (baseline - ASCENT * em < bottom - EPS) return false
      bottom = baseline + (count - 1) * LINE * em + DESCENT * em
      return bottom <= textBottom + EPS
    })
  })
  return fits ? { font, barcodeH, barcodeY, textTop, pitch, columns: [fields.length] } : null
}

/** Column shapes to try: [n] is one column, [k, n - k] is two. */
function columnShapes(count, columnCount) {
  if (columnCount === 1) return [[count]]
  return Array.from({ length: Math.max(0, count - 1) }, (_, i) => [i + 1, count - i - 1])
}

const columnWidth = (dims, columnCount) =>
  (dims.width - SAFE * 2 - COLUMN_GAP * (columnCount - 1)) / columnCount

/** Tallest text block across all rows, in mm. Stops early once over `limit`. */
function tallestBlock(fields, cellRows, shape, font, width, limit = Infinity) {
  let tallest = 0
  for (const cells of cellRows) {
    let i = 0
    for (const count of shape) {
      let h = 0
      for (const end = i + count; i < end; i++) {
        const em = font * fields[i].scale * PT_TO_MM
        const lines = isSingleLine(cells[i], width / em)
          ? cells[i].paragraphs.length
          : wrapCell(cells[i], width / em).length
        h += lines * LINE * em
      }
      if (h > tallest) tallest = h
      if (tallest > limit) return tallest
    }
  }
  return tallest
}

function solve(template, fields, cellRows, dims, barcodeType) {
  const small = solveSmallLabel(template, fields, cellRows, dims)
  if (small) return small

  const barcodeW = maxBarcodeWidth(barcodeType, dims.width - SAFE * 2)
  if (!(barcodeW > 0) || !(dims.height > 0)) return null

  const topPad = template.barcodeOnTop ? 1 : 0
  const usable = dims.height - SAFE * 2 - topPad
  const fullBarcodeH = Math.max(
    MIN_BARCODE_H,
    Math.min((dims.height - SAFE * 2) * 0.45, barcodeW * 0.7),
  )
  const spaceFor = (barcodeH) => usable - barcodeH - BARCODE_GAP

  const finish = (font, barcodeH, columns) => ({
    font,
    barcodeH,
    columns,
    barcodeY: template.barcodeOnTop ? SAFE + topPad : dims.height - SAFE - barcodeH,
    textTop: template.barcodeOnTop ? SAFE + topPad + barcodeH + BARCODE_GAP : SAFE,
    textH: spaceFor(barcodeH),
  })

  if (fields.length === 0) {
    return usable >= fullBarcodeH ? finish(MIN_FONT, fullBarcodeH, [0]) : null
  }

  const maxFont = Math.max(MIN_FONT, 7 * (dims.height / 30))
  const fonts = []
  for (let f = maxFont; f > MIN_FONT; f -= 0.5) fonts.push(Math.round(f * 10) / 10)
  fonts.push(MIN_FONT)

  for (const columnCount of [1, 2]) {
    const width = columnWidth(dims, columnCount)
    const shapes = columnShapes(fields.length, columnCount)
    if (width <= 0 || shapes.length === 0) continue

    const everyCell = (font, test) =>
      cellRows.every((cells) =>
        cells.every((cell, i) => test(cell, width / (font * fields[i].scale * PT_TO_MM))))

    const space = spaceFor(fullBarcodeH)
    const shapeAt = (font) => {
      let best = null
      let bestH = space + EPS
      for (const shape of shapes) {
        const h = tallestBlock(fields, cellRows, shape, font, width, bestH)
        if (h <= bestH && (!best || h < bestH)) { best = shape; bestH = h }
      }
      return best
    }

    // Leftover space is shared out by layoutLabel, so a bigger font uses up the
    // line spacing first and only then has to shrink.
    const wrapped = fonts.find((f) =>
      (f === MIN_FONT || everyCell(f, (c, w) => !hasSplitWord(c, w))) && shapeAt(f))
    if (wrapped) {
      const single = fonts.find((f) =>
        f <= wrapped && f >= wrapped * SINGLE_LINE_PREFERENCE && everyCell(f, isSingleLine) && shapeAt(f))
      const font = single ?? wrapped
      return finish(font, fullBarcodeH, shapeAt(font))
    }

    // Smallest text still does not fit: take height from the barcode
    let best = null
    let bestH = Infinity
    for (const shape of shapes) {
      const h = tallestBlock(fields, cellRows, shape, MIN_FONT, width, bestH)
      if (h < bestH) { best = shape; bestH = h }
    }
    const barcodeH = Math.min(fullBarcodeH, usable - BARCODE_GAP - bestH)
    if (barcodeH >= MIN_BARCODE_H) return finish(MIN_FONT, barcodeH, best)
  }
  return null
}

/** Fewest fields to drop so the rest fits, last-picked first. */
function findFieldsToRemove(fields, tryFields, heightOf) {
  let remaining = [...fields]
  const removed = []
  while (remaining.length > 0) {
    const single = [...remaining].reverse().find((f) => tryFields(remaining.filter((r) => r !== f)))
    if (single) return [...removed, single.column]
    const tallest = remaining.reduce((a, b) => (heightOf(b) >= heightOf(a) ? b : a))
    remaining = remaining.filter((f) => f !== tallest)
    removed.push(tallest.column)
  }
  return null
}

/**
 * Work out all layouts for a job. Sizes come from the longest values across
 * all rows, so every label in the job uses the same font size.
 *
 * `fits: false` means the label must not be printed. `removeFields` then names
 * the fields to drop, or is null when the label is too small whatever is dropped.
 *
 * `badBarcode` is the first value that cannot be drawn as a barcode, or null.
 */
export function generateLayouts({ fields, barcodeCol, barcodeType, columnStyles, dimensions, rows }) {
  const allFields = makeFields((fields ?? []).filter((f) => f !== barcodeCol), columnStyles)
  const cache = new Map()
  const cellFor = (row, field) => {
    const value = String(row[field.column] ?? '')
    const key = `${field.bold ? 'b' : 'n'}${value}`
    if (!cache.has(key)) cache.set(key, measureCell(value, field.bold))
    return cache.get(key)
  }

  const badRow = rows.find((row) => !canDrawBarcode(row[barcodeCol], barcodeType))
  const badBarcode = badRow ? String(badRow[barcodeCol] ?? '') : null

  return LAYOUT_TEMPLATES.map((template) => {
    const shown = (list) => list.slice(0, template.maxFields ?? list.length)
    const trySolve = (list) => {
      const used = shown(list)
      return solve(template, used, rows.map((r) => used.map((f) => cellFor(r, f))), dimensions, barcodeType)
    }

    const sizes = trySolve(allFields)
    const layout = {
      id: template.id,
      name: template.name,
      description: template.description,
      align: template.align,
      fields: shown(allFields),
      barcodeCol,
      barcodeType,
      dimensions,
      fits: Boolean(sizes),
      sizes,
      removeFields: [],
      badBarcode,
    }
    if (!sizes) {
      const width = columnWidth(dimensions, 1)
      const heights = new Map(allFields.map((f) => [
        f,
        width > 0 ? tallestBlock([f], rows.map((r) => [cellFor(r, f)]), [1], MIN_FONT, width) : 0,
      ]))
      layout.removeFields = findFieldsToRemove(layout.fields, trySolve, (f) => heights.get(f))
    }
    return layout
  })
}

// ------------------------------------------------------------- placing a label

/**
 * Everything to draw on one label, in mm.
 * Text elements: x is the left edge, y is the baseline, fontSize is in pt.
 */
export function layoutLabel(layout, row) {
  const { sizes, fields, dimensions: dims, align } = layout
  if (!sizes) return []

  const elements = []
  const width = columnWidth(dims, sizes.columns.length)
  const columns = []
  let next = 0
  sizes.columns.forEach((count, c) => {
    const x = SAFE + c * (width + COLUMN_GAP)
    const blocks = fields.slice(next, next + count).map((field, index) => {
      const font = sizes.font * field.scale
      const em = font * PT_TO_MM
      const lines = wrapCell(measureCell(row[field.column], field.bold), width / em)
      return { field, index, font, em, lines, height: lines.length * LINE * em }
    }).filter((b) => b.lines.length > 0)
    next += count
    columns.push({ x, blocks })
  })

  // Same gap above, between and below the fields. The fullest column decides.
  const gap = sizes.pitch ? 0 : Math.max(0, Math.min(...columns.map(({ blocks }) =>
    (sizes.textH - blocks.reduce((sum, b) => sum + b.height, 0)) / (blocks.length + 1))))

  columns.forEach(({ x, blocks }) => {
    let top = sizes.textTop + gap
    blocks.forEach(({ field, index, font, em, lines, height }) => {
      const firstBaseline = sizes.pitch
        ? sizes.textTop + index * sizes.pitch + font * 0.35
        : top + ASCENT * em
      lines.forEach((line, i) => {
        const lineWidth = line.width * em
        elements.push({
          type: 'text',
          column: field.column,
          text: line.text,
          x: align === 'center' ? x + (width - lineWidth) / 2 : x,
          y: firstBaseline + i * LINE * em,
          width: lineWidth,
          fontSize: font,
          fontWeight: field.bold ? 'bold' : 'normal',
        })
      })
      top += height + gap
    })
  })

  const barcode = layoutBarcode({
    value: row[layout.barcodeCol],
    type: layout.barcodeType,
    y: sizes.barcodeY,
    height: sizes.barcodeH,
    boxWidth: dims.width - SAFE * 2,
    labelWidth: dims.width,
  })
  if (barcode) elements.push(barcode)
  return elements
}
