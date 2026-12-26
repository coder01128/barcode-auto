// 2D codes (GS1 DataMatrix and GS1 Digital Link QR) as a grid of dark and
// light squares. The PDF and the on-screen preview both draw this grid as
// plain rectangles, so the code is sharp at any size and both match exactly.
//
// bwip-js does the encoding and checks the GS1 data (check digits, dates,
// allowed characters) before it makes a code. Only these three encoders are
// imported, so the rest of bwip-js is left out of the app.

import { gs1datamatrix, gs1dldatamatrix, gs1dlqrcode } from 'bwip-js/browser'

const ENCODERS = { gs1datamatrix, gs1dldatamatrix, gs1dlqrcode }

/** White border the scanner needs, in squares: 1 for Data Matrix, 4 for QR. */
export const QUIET_SQUARES = { gs1datamatrix: 1, gs1dldatamatrix: 1, gs1dlqrcode: 4 }

/**
 * Collects the outline bwip-js draws, in squares. Holes in the outline are
 * light, so a square is dark when its centre is inside an odd number of outlines.
 */
function recorder() {
  const polygons = []
  let size = null
  return {
    setopts() {},
    scale() { return [1, 1] },
    measure() { return { width: 0, ascent: 0, descent: 0 } },
    init(width, height) { size = { width, height } },
    line() {},
    polygon(points) { polygons.push(points) },
    hexagon() {},
    ellipse() {},
    fill() {},
    text() {},
    end() { return { size, polygons } },
  }
}

function insideCount(x, y, polygons) {
  let count = 0
  for (const pts of polygons) {
    for (let i = 0, j = pts.length - 1; i < pts.length; j = i++) {
      const [xi, yi] = pts[i]
      const [xj, yj] = pts[j]
      if ((yi > y) !== (yj > y) && x < ((xj - xi) * (y - yi)) / (yj - yi) + xi) count++
    }
  }
  return count
}

const cache = new Map()

/**
 * Encode text as a 2D code.
 * @param {'gs1datamatrix'|'gs1dldatamatrix'|'gs1dlqrcode'} kind
 * @returns {{ kind, size: number, dark: boolean[][] } | { error: string }}
 *   dark[row][col], row 0 at the top, without the white border
 */
export function encodeMatrix(kind, text) {
  const key = `${kind}\n${text}`
  if (cache.has(key)) return cache.get(key)
  let result
  try {
    const { size, polygons } = ENCODERS[kind]({ text, scale: 1, paddingwidth: 0, paddingheight: 0 }, recorder())
    const n = size.width
    // Outline y runs down from the top edge, like the grid rows
    const dark = Array.from({ length: n }, (_, row) =>
      Array.from({ length: n }, (_, col) => insideCount(col + 0.5, row + 0.5, polygons) % 2 === 1))
    result = { kind, size: n, dark }
  } catch (err) {
    result = { error: String(err?.message ?? err).replace(/^bwipp\.\w+#\d+:\s*/, '') }
  }
  if (cache.size > 2000) cache.clear()
  cache.set(key, result)
  return result
}

/**
 * The dark squares as rectangles, one per run of dark squares in a row, in
 * squares from the top-left corner of the code (border not included).
 */
export function darkRuns(dark) {
  const runs = []
  dark.forEach((line, y) => {
    let start = -1
    for (let x = 0; x <= line.length; x++) {
      if (x < line.length && line[x]) {
        if (start < 0) start = x
      } else if (start >= 0) {
        runs.push({ x: start, y, w: x - start })
        start = -1
      }
    }
  })
  return runs
}
