// The only place label positions are worked out. LayoutPicker, LabelPreview and
// pdfGenerator all draw what layoutLabel() returns, so they cannot disagree.
//
//   generateLayouts()  looks at every row and picks one set of sizes for the job
//   layoutLabel()      places one row's text and barcode using those sizes

import { jsPDF } from 'jspdf'
import { canDrawBarcode, extraQuiet, layoutBarcode, maxBarcodeWidth } from './barcodeRender.js'
import { encodeMatrix, QUIET_SQUARES } from './matrixRender.js'
import { DEFAULT_DOMAIN, digitalLink, elementString, gs1PartsForRow, hriLines, linearForGtin } from './gs1.js'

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

// `rows` templates are placed row by row (solveRows / placeRows). A row is one
// field, or two fields side by side: left-aligned and right-aligned on one
// baseline. A pair that cannot fit on one line in every row of the job is
// stacked instead, the same way on every label.
//
// `order` lists roles ({ name, price, sku } columns from the caller) to put
// first, top to bottom. Fields without a role keep the order they were picked
// in. A `fieldOrder` from the caller (the person dragged the fields into an
// order) replaces `order` in every template.
const LAYOUT_TEMPLATES = [
  {
    id: 'price-tag',
    name: 'Price tag',
    description: 'Big, easy-to-read price. Name and SKU on top, barcode below.',
    align: 'left',
    rows: 'price-tag',
    order: ['name', 'sku', 'price'],
    largeScale: 1.8,
    barcodeShare: 0.45,
  },
  {
    id: 'stacked',
    name: 'Stacked',
    description: 'SKU, name and price in a list above the barcode. Good for stock rooms.',
    align: 'left',
    order: ['sku', 'name', 'price'],
  },
  {
    id: 'compact',
    name: 'Compact',
    description: 'Largest barcode, name and price on one line. Best for small labels.',
    align: 'left',
    rows: 'compact',
    order: ['name', 'price'],
    maxFields: 2,
    barcodeShare: 0.6,
  },
]

const PAIR_GAP = 2 // between the two fields of a side-by-side row, mm
const MAX_LARGE_SCALE = 4 // a Large field grows up to this many times the base font
const ROW_GAP_EM = 0.35 // most space added between rows, in em of the row below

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

function makeFields(columns, columnStyles, largeScale = LARGE_SCALE) {
  return columns.map((column) => ({
    column,
    bold: Boolean(columnStyles?.[column]?.isBold),
    scale: columnStyles?.[column]?.isLarge ? largeScale : 1,
  }))
}

/**
 * Fields in the order a template shows them, top to bottom: the caller's own
 * order when there is one, otherwise the template's roles first, then the rest.
 */
function orderFields(template, fields, roles, fieldOrder) {
  if (fieldOrder?.length) {
    const pos = (f) => {
      const i = fieldOrder.indexOf(f.column)
      return i < 0 ? fieldOrder.length : i
    }
    return [...fields].sort((a, b) => pos(a) - pos(b))
  }
  if (!template.order || !roles) return fields
  const first = template.order
    .map((role) => fields.find((f) => f.column === roles[role]))
    .filter(Boolean)
  return [...first, ...fields.filter((f) => !first.includes(f))]
}

/** Row plan for a `rows` template, as indexes into `fields`. */
function planRows(template, fields, roles) {
  const at = (role) => (roles ? fields.findIndex((f) => f.column === roles[role]) : -1)
  const rows = []
  const used = new Set()
  const add = (left, right) => {
    if (left < 0 && right < 0) return
    const row = left >= 0 ? { left } : { left: right }
    if (left >= 0 && right >= 0) row.right = right
    rows.push(row)
    used.add(row.left)
    if (row.right !== undefined) used.add(row.right)
  }
  if (template.rows === 'compact') {
    add(fields.length > 0 ? 0 : -1, fields.length > 1 ? 1 : -1)
    fields.forEach((_, i) => { if (!used.has(i)) rows.push({ left: i }) })
    return rows
  }
  // Price tag: rows follow the field order. Name with the SKU straight after
  // it share a row (SKU on the right) when they fit side by side.
  const name = at('name')
  const sku = at('sku')
  for (let i = 0; i < fields.length; i++) {
    if (i === name && sku === i + 1) {
      add(i, i + 1)
      i++
    } else {
      add(i, -1)
    }
  }
  return rows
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

// ------------------------------------------------------------- row templates

/** Lines a cell takes at this font, wrapped to `width` mm. */
function cellLines(cell, field, font, width) {
  const em = font * field.scale * PT_TO_MM
  return isSingleLine(cell, width / em) ? cell.paragraphs.length : wrapCell(cell, width / em).length
}

/**
 * Height of one data row's text, in mm, or Infinity when `paired` is asked
 * for and a side-by-side row cannot fit on one line.
 */
function rowsHeight(plan, fields, cells, font, width, paired) {
  let h = 0
  for (const row of plan) {
    const parts = row.right === undefined ? [row.left] : [row.left, row.right]
    const filled = parts.filter((i) => cells[i].paragraphs.length > 0)
    if (paired && filled.length === 2) {
      const [a, b] = filled
      const emA = font * fields[a].scale * PT_TO_MM
      const emB = font * fields[b].scale * PT_TO_MM
      if (!isSingleLine(cells[a], Infinity) || !isSingleLine(cells[b], Infinity)) return Infinity
      const w = cells[a].paragraphs[0].width * emA + PAIR_GAP + cells[b].paragraphs[0].width * emB
      if (w > width + EPS) return Infinity
      h += LINE * Math.max(emA, emB)
      continue
    }
    for (const i of filled) h += cellLines(cells[i], fields[i], font, width) * LINE * font * fields[i].scale * PT_TO_MM
  }
  return h
}

function solveRows(template, plan, fields, cellRows, dims, barcodeType) {
  const width = dims.width - SAFE * 2
  const barcodeW = maxBarcodeWidth(barcodeType, width)
  if (!(barcodeW > 0) || !(dims.height > 0) || width <= 0) return null

  const usable = dims.height - SAFE * 2
  const fullBarcodeH = Math.max(
    MIN_BARCODE_H,
    Math.min(usable * (template.barcodeShare ?? 0.45), barcodeW * 0.7),
  )
  const spaceFor = (barcodeH) => usable - barcodeH - BARCODE_GAP
  const hasPair = plan.some((r) => r.right !== undefined)

  const finish = (font, barcodeH, paired) => ({
    font,
    barcodeH,
    barcodeY: dims.height - SAFE - barcodeH,
    textTop: SAFE,
    textH: spaceFor(barcodeH),
    rows: plan,
    paired,
    columns: [fields.length],
  })

  if (fields.length === 0) return usable >= fullBarcodeH ? finish(MIN_FONT, fullBarcodeH, false) : null

  const maxFont = Math.max(MIN_FONT, 7 * (dims.height / 30))
  const fonts = []
  for (let f = maxFont; f > MIN_FONT; f -= 0.5) fonts.push(Math.round(f * 10) / 10)
  fonts.push(MIN_FONT)

  const tallest = (font, paired, limit = Infinity) => {
    let t = 0
    for (const cells of cellRows) {
      t = Math.max(t, rowsHeight(plan, fields, cells, font, width, paired))
      if (t > limit) break
    }
    return t
  }
  const noSplitWords = (font) => cellRows.every((cells) =>
    cells.every((cell, i) => !hasSplitWord(cell, width / (font * fields[i].scale * PT_TO_MM))))
  const space = spaceFor(fullBarcodeH)
  const fitsAt = (font, paired) =>
    (font === MIN_FONT || noSplitWords(font)) && tallest(font, paired, space) <= space + EPS

  const stacked = fonts.find((f) => fitsAt(f, false))
  const paired = hasPair ? fonts.find((f) => fitsAt(f, true)) : undefined

  // Large fields then grow into any space left, so a big label gets a big price
  const grow = (sizes) => {
    const large = fields.map((f, i) => (f.scale > 1 ? i : -1)).filter((i) => i >= 0)
    if (large.length === 0) return sizes
    const base = fields[large[0]].scale
    for (let s = MAX_LARGE_SCALE; s > base + EPS; s -= 0.1) {
      const scaled = fields.map((f) => (f.scale > 1 ? { ...f, scale: Math.round(s * 10) / 10 } : f))
      const ok = cellRows.every((cells) =>
        large.every((i) => isSingleLine(cells[i], width / (sizes.font * scaled[i].scale * PT_TO_MM)))
        && rowsHeight(plan, scaled, cells, sizes.font, width, sizes.paired) <= sizes.textH + EPS)
      if (ok) return { ...sizes, scales: Object.fromEntries(large.map((i) => [fields[i].column, scaled[i].scale])) }
    }
    return sizes
  }

  if (paired !== undefined && (stacked === undefined || paired >= stacked * SINGLE_LINE_PREFERENCE)) {
    return grow(finish(paired, fullBarcodeH, true))
  }
  if (stacked !== undefined) return grow(finish(stacked, fullBarcodeH, false))

  // Smallest text still does not fit: take height from the barcode
  const options = [false, ...(hasPair ? [true] : [])]
    .map((p) => ({ p, h: tallest(MIN_FONT, p) }))
    .sort((a, b) => a.h - b.h)
  const best = options[0]
  const barcodeH = Math.min(fullBarcodeH, usable - BARCODE_GAP - best.h)
  return barcodeH >= MIN_BARCODE_H ? finish(MIN_FONT, barcodeH, best.p) : null
}

/** Text elements for a `rows` template, top-packed above the barcode. */
function placeRows(layout, row) {
  const { sizes, fields, dimensions: dims } = layout
  const width = dims.width - SAFE * 2
  const blocks = []
  for (const r of sizes.rows) {
    const parts = (r.right === undefined ? [r.left] : [r.left, r.right])
      .map((i) => {
        const field = fields[i]
        const font = sizes.font * field.scale
        const em = font * PT_TO_MM
        const cell = measureCell(row[field.column], field.bold)
        return { field, font, em, cell }
      })
      .filter((p) => p.cell.paragraphs.length > 0)
    if (parts.length === 0) continue
    if (sizes.paired && parts.length === 2) {
      const em = Math.max(parts[0].em, parts[1].em)
      blocks.push({ kind: 'pair', parts, em, height: LINE * em })
    } else {
      parts.forEach((p) => {
        const lines = wrapCell(p.cell, width / p.em)
        blocks.push({ kind: 'single', parts: [p], lines, em: p.em, height: lines.length * LINE * p.em })
      })
    }
  }

  const used = blocks.reduce((sum, b) => sum + b.height, 0)
  const spare = Math.max(0, sizes.textH - used)
  const elements = []
  let top = sizes.textTop
  blocks.forEach((b, index) => {
    if (index > 0) top += Math.min(spare / blocks.length, ROW_GAP_EM * b.em)
    const text = (p, line, x, y) => elements.push({
      type: 'text',
      column: p.field.column,
      text: line.text,
      x,
      y,
      width: line.width * p.em,
      fontSize: p.font,
      fontWeight: p.field.bold ? 'bold' : 'normal',
    })
    if (b.kind === 'pair') {
      const baseline = top + ASCENT * b.em
      const [l, r] = b.parts
      const lLine = { text: l.cell.paragraphs[0].text, width: l.cell.paragraphs[0].width }
      const rLine = { text: r.cell.paragraphs[0].text, width: r.cell.paragraphs[0].width }
      text(l, lLine, SAFE, baseline)
      text(r, rLine, SAFE + width - rLine.width * r.em, baseline)
    } else {
      const p = b.parts[0]
      b.lines.forEach((line, i) => text(p, line, SAFE, top + ASCENT * p.em + i * LINE * p.em))
    }
    top += b.height
  })
  return elements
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
export function generateLayouts({ fields, barcodeCol, barcodeType, columnStyles, dimensions, rows, roles, fieldOrder, gs1 }) {
  const twoD = TWO_D_TYPES.includes(barcodeType)
  const columns = (fields ?? []).filter((f) => f !== barcodeCol)
  const cache = new Map()
  const cellFor = (row, field) => {
    const value = String(row[field.column] ?? '')
    const key = `${field.bold ? 'b' : 'n'}${value}`
    if (!cache.has(key)) cache.set(key, measureCell(value, field.bold))
    return cache.get(key)
  }

  // 2D codes: the first row whose GS1 data cannot go in a code, then the rows
  // with the most data, which make the biggest codes, for the size check
  let badBarcode = null
  let badGs1 = null
  let biggest = []
  if (twoD) {
    const withParts = []
    for (let i = 0; i < rows.length; i++) {
      const { parts, problem } = gs1PartsForRow(rows[i], barcodeCol, gs1)
      if (problem) { badGs1 = { row: i + 1, ...problem }; break }
      withParts.push({ row: rows[i], length: codePayloads(parts, barcodeType, gs1)[0].text.length })
    }
    biggest = withParts.sort((a, b) => b.length - a.length).slice(0, 3).map((p) => p.row)
  } else {
    const badRow = rows.find((row) => !canDrawBarcode(row[barcodeCol], barcodeType))
    badBarcode = badRow ? String(badRow[barcodeCol] ?? '') : null
  }

  return LAYOUT_TEMPLATES.map((template) => {
    const allFields = orderFields(template, makeFields(columns, columnStyles, template.largeScale), roles, fieldOrder)
    const shown = (list) => list.slice(0, template.maxFields ?? list.length)
    const trySolve = (list) => {
      const used = shown(list)
      const cellRows = rows.map((r) => used.map((f) => cellFor(r, f)))
      return template.rows
        ? solveRows(template, planRows(template, used, roles), used, cellRows, dimensions, barcodeType)
        : solve(template, used, cellRows, dimensions, barcodeType)
    }

    const sizes = trySolve(allFields)
    const layout = {
      id: template.id,
      name: template.name,
      description: template.description,
      align: template.align,
      fields: shown(allFields).map((f) => (sizes?.scales?.[f.column] ? { ...f, scale: sizes.scales[f.column] } : f)),
      barcodeCol,
      barcodeType,
      dimensions,
      fits: Boolean(sizes),
      sizes,
      removeFields: [],
      badBarcode,
      badGs1,
      gs1: twoD ? gs1 ?? {} : null,
      codeProblem: null,
    }
    // A 2D code needs room of its own: check the biggest ones fit the space left for it
    if (sizes && twoD && !badGs1) {
      for (const row of biggest) {
        const { problem, tooNarrowForDual } = placeCode2D(layout, row)
        if (problem) {
          layout.fits = false
          layout.removeFields = null
          layout.codeProblem = problem
          layout.dualTooNarrow = Boolean(tooNarrowForDual)
          break
        }
      }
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
  if (sizes.rows) return [...placeRows(layout, row), ...barcodeFor(layout, row)]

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

  return [...elements, ...barcodeFor(layout, row)]
}

function barcodeFor(layout, row) {
  const { sizes, dimensions: dims } = layout
  if (TWO_D_TYPES.includes(layout.barcodeType)) return placeCode2D(layout, row).elements
  const barcode = layoutBarcode({
    value: row[layout.barcodeCol],
    type: layout.barcodeType,
    y: sizes.barcodeY,
    height: sizes.barcodeH,
    boxWidth: dims.width - SAFE * 2,
    labelWidth: dims.width,
  })
  return barcode ? [barcode] : []
}

// ------------------------------------------------------------------ 2D codes

const TWO_D_TYPES = ['gs1dm', 'gs1qr']

// Square sizes, mm. Whole 203 dpi printer dots (0.125 mm), so every square
// prints the same size. GS1 asks for at least 0.396 mm at shop tills; smaller
// squares still scan on camera scanners, down to two dots.
const SQUARE_STEP = 0.125
const MAX_SQUARE = 0.75
const MIN_SQUARE = 0.25
const RETAIL_SQUARE = 0.396
const NOMINAL_SQUARE = 0.5
// 1D bars next to a 2D code: GS1's smallest EAN/UPC (80 %) and its normal size
const MIN_LINEAR = { ean13: 0.264, ean8: 0.264, upca: 0.264, itf14: 0.495 }
const NOMINAL_LINEAR = { ean13: 0.33, ean8: 0.33, upca: 0.33, itf14: 0.635 }
const HRI_GAP = 1.5 // between a 2D code and its text, mm

/** What goes in the code, best first: a QR falls back to a Data Matrix with the same link. */
function codePayloads(parts, type, gs1) {
  if (type === 'gs1qr') {
    const uri = digitalLink(parts, gs1?.domain || DEFAULT_DOMAIN)
    return [{ kind: 'gs1dlqrcode', text: uri }, { kind: 'gs1dldatamatrix', text: uri }]
  }
  return [{ kind: 'gs1datamatrix', text: elementString(parts) }]
}

const floorTo = (v, step) => Math.floor(v / step + EPS) * step

function matrixElement(code, x, y, square) {
  const quiet = QUIET_SQUARES[code.kind]
  return {
    type: 'matrix',
    kind: code.kind,
    x: x + quiet * square,
    y: y + quiet * square,
    width: code.size * square,
    height: code.size * square,
    module: square,
    quiet,
    dark: code.dark,
    // the code plus its white border: nothing else may be drawn in here
    outer: { x, y, width: (code.size + 2 * quiet) * square, height: (code.size + 2 * quiet) * square },
    belowRetail: square < RETAIL_SQUARE - EPS,
  }
}

/** Biggest square size that fits `side` mm, border included, or 0. */
function squareFor(code, side) {
  const square = Math.min(MAX_SQUARE, floorTo(side / (code.size + 2 * QUIET_SQUARES[code.kind]), SQUARE_STEP))
  return square >= MIN_SQUARE - EPS ? square : 0
}

/** The 2D code's data as text beside it, sized to the space, or [] if it cannot fit. */
function hriText(parts, x, y, width, height) {
  const lines = hriLines(parts)
  const widest = Math.max(...lines.map((l) => textWidth(l, false)))
  const font = Math.min(8, width / (widest * PT_TO_MM), height / (lines.length * LINE * PT_TO_MM))
  if (!(font >= MIN_FONT - EPS)) return []
  const size = Math.floor(font * 10) / 10
  const em = size * PT_TO_MM
  return lines.map((text, i) => ({
    type: 'text',
    column: null,
    text,
    x,
    y: y + ASCENT * em + i * LINE * em,
    width: textWidth(text, false) * em,
    fontSize: size,
    fontWeight: 'normal',
  }))
}

/**
 * The code area for a 2D type, in the barcode's place at the bottom.
 *   2D only:      the code on the left, its data as text beside it
 *   Dual marking: the EAN-13 / UPC-A on the left, the 2D code on the right
 * @returns {{ elements: object[], problem: string|null, tooNarrowForDual?: boolean }}
 */
function placeCode2D(layout, row) {
  const { sizes, dimensions: dims, gs1 } = layout
  const { parts } = gs1PartsForRow(row, layout.barcodeCol, gs1 ?? {})
  if (!parts) return { elements: [], problem: null } // reported as badGs1
  const left = SAFE
  const top = sizes.barcodeY
  const width = dims.width - SAFE * 2
  const height = sizes.barcodeH

  const codes = codePayloads(parts, layout.barcodeType, gs1).map((p) => ({ ...p, ...encodeMatrix(p.kind, p.text) }))
  const broken = codes.find((c) => c.error)
  if (broken) return { elements: [], problem: `This product's data cannot go in a 2D code: ${broken.error}` }

  if (!gs1?.dual) {
    for (const code of codes) {
      const square = squareFor(code, Math.min(height, width))
      if (!square) continue
      const m = matrixElement(code, left, top + (height - (code.size + 2 * QUIET_SQUARES[code.kind]) * square) / 2, square)
      m.fellBack = code !== codes[0]
      const textX = m.outer.x + m.outer.width + HRI_GAP
      const text = hriText(parts, textX, m.outer.y, left + width - textX, m.outer.height)
      return { elements: [m, ...text], problem: null }
    }
    return { elements: [], problem: 'The 2D code does not fit the space left for it. Pick a taller label, or turn off a field.' }
  }

  // Dual marking: try each square size, keep the one that gives both codes the most of their normal size
  const linear = linearForGtin(parts.gtin)
  let best = null
  for (const code of codes) {
    const most = squareFor(code, height)
    for (let square = most; square >= MIN_SQUARE - EPS; square -= SQUARE_STEP) {
      const side = (code.size + 2 * QUIET_SQUARES[code.kind]) * square
      let box = width - side
      let bars = null
      for (let pass = 0; pass < 2 && box > 0; pass++) {
        bars = layoutBarcode({ value: linear.value, type: linear.type, y: top, height, boxWidth: box, labelWidth: dims.width, x: left })
        if (!bars) break
        const clear = extraQuiet(linear.type) * bars.module
        if (bars.width + clear <= width - side + EPS) break
        box = width - side - clear
        bars = null
      }
      if (!bars || bars.module < MIN_LINEAR[linear.type] - EPS) continue
      const score = Math.min(square / NOMINAL_SQUARE, bars.module / NOMINAL_LINEAR[linear.type])
      if (!best || score > best.score + EPS) best = { score, code, square, side, bars }
    }
    if (best) break // a QR that fits beats the Data Matrix fallback
  }
  if (!best) {
    const smallest = codes.map((c) => (c.size + 2 * QUIET_SQUARES[c.kind]) * MIN_SQUARE).sort((a, b) => a - b)[0]
    const bars = layoutBarcode({ value: linear.value, type: linear.type, y: top, height, boxWidth: 1000, labelWidth: 1000, x: 0 })
    const barsWidth = bars ? (bars.width / bars.module) * MIN_LINEAR[linear.type] : 0
    const need = Math.ceil(smallest + barsWidth + extraQuiet(linear.type) * MIN_LINEAR[linear.type] + SAFE * 2)
    return {
      elements: [],
      tooNarrowForDual: true,
      problem: `Both barcodes side by side need a label at least ${need} mm wide. Pick a wider size, or turn off the ${linear.type === 'upca' ? 'UPC-A' : linear.type === 'ean8' ? 'EAN-8' : linear.type === 'itf14' ? 'ITF-14' : 'EAN-13'} next to the 2D code.`,
    }
  }
  const m = matrixElement(best.code, left + width - best.side, top + (height - best.side) / 2, best.square)
  m.fellBack = best.code !== codes[0]
  return { elements: [best.bars, m], problem: null }
}

/** Template ids in the order the app offers them. */
export const LAYOUT_IDS = LAYOUT_TEMPLATES.map((t) => t.id)
