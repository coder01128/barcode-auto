// A4 sticker sheets: many labels on one page. All measurements are in mm.
//
// A sheet is { columns, rows, marginTop, marginLeft, gapX, gapY, startAt }.
// startAt is the first unused sticker, counted from 1, left to right then down.

export const A4 = { width: 210, height: 297 }

const EPS = 0.01
const round = (n) => Math.round(n * 100) / 100

const usedWidth = (label, sheet) => sheet.columns * label.width + (sheet.columns - 1) * sheet.gapX
const usedHeight = (label, sheet) => sheet.rows * label.height + (sheet.rows - 1) * sheet.gapY

/** Margins that put the block of stickers in the middle of the page. */
export function centredMargins(label, sheet) {
  return {
    marginLeft: Math.max(0, round((A4.width - usedWidth(label, sheet)) / 2)),
    marginTop: Math.max(0, round((A4.height - usedHeight(label, sheet)) / 2)),
  }
}

// Common sheets. Sizes are the published ones; the stickers sit centred on the page.
export const SHEET_PRESETS = [
  { width: 38.1, height: 21.2, columns: 5, rows: 13, gapX: 2.5 },
  { width: 63.5, height: 33.9, columns: 3, rows: 8, gapX: 2.5 },
  { width: 70, height: 37, columns: 3, rows: 8, gapX: 0 },
  { width: 63.5, height: 38.1, columns: 3, rows: 7, gapX: 2.5 },
  { width: 99.1, height: 38.1, columns: 2, rows: 7, gapX: 2.5 },
  { width: 99.1, height: 67.7, columns: 2, rows: 4, gapX: 2.5 },
].map(({ width, height, ...grid }) => {
  const label = { width, height }
  const sheet = { ...grid, gapY: 0 }
  return { label, sheet: { ...sheet, ...centredMargins(label, sheet) } }
})

export const stickersPerSheet = (sheet) => sheet.columns * sheet.rows

/** Pages needed for a job, counting the stickers skipped on the first sheet. */
export const sheetsNeeded = (sheet, labelCount) =>
  Math.ceil((sheet.startAt - 1 + labelCount) / stickersPerSheet(sheet))

/** Top-left corner of a sticker. `slot` counts from 0 on each page. */
export function stickerPosition(label, sheet, slot) {
  return {
    x: sheet.marginLeft + (slot % sheet.columns) * (label.width + sheet.gapX),
    y: sheet.marginTop + Math.floor(slot / sheet.columns) * (label.height + sheet.gapY),
  }
}

/** What is wrong with the sheet settings, in plain words, or null. */
export function sheetProblem(label, sheet) {
  if (!(label.width > 0) || !(label.height > 0)) return 'Enter the width and height of one sticker.'
  if (![sheet.columns, sheet.rows].every((n) => Number.isInteger(n) && n >= 1)) {
    return 'Stickers across and down must be whole numbers, 1 or more.'
  }
  if ([sheet.marginTop, sheet.marginLeft, sheet.gapX, sheet.gapY].some((n) => !(n >= 0))) {
    return 'Margins and gaps cannot be less than 0.'
  }
  const right = sheet.marginLeft + usedWidth(label, sheet)
  const bottom = sheet.marginTop + usedHeight(label, sheet)
  if (right > A4.width + EPS) return `These stickers are ${round(right - A4.width)}mm too wide for an A4 page.`
  if (bottom > A4.height + EPS) return `These stickers are ${round(bottom - A4.height)}mm too tall for an A4 page.`
  if (!Number.isInteger(sheet.startAt) || sheet.startAt < 1 || sheet.startAt > stickersPerSheet(sheet)) {
    return `The first sticker must be a whole number from 1 to ${stickersPerSheet(sheet)}.`
  }
  return null
}
