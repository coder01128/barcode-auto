import { jsPDF } from 'jspdf'
import { layoutLabel } from './layoutEngine'
import { renderBarcode } from './barcodeRender'
import { darkRuns } from './matrixRender'
import { A4, stickerPosition, stickersPerSheet } from './labelSheet'

/** Labels printed for one row. */
export function copiesOf(row, qtyCol, useQty) {
  return qtyCol && useQty ? Math.max(0, parseInt(row[qtyCol], 10) || 1) : 1
}

/** How many labels a job prints, quantities included. */
export function countLabels(rows, qtyCol, useQty) {
  return rows.reduce((sum, row) => sum + copiesOf(row, qtyCol, useQty), 0)
}

/** One entry per label to print, in spreadsheet order, up to maxLabels. */
function expandRows(rows, qtyCol, useQty, maxLabels) {
  const expanded = []
  for (const row of rows) {
    const copies = copiesOf(row, qtyCol, useQty)
    for (let i = 0; i < copies; i++) {
      if (expanded.length >= maxLabels) return expanded
      expanded.push(row)
    }
  }
  return expanded
}

export function generateLabelPdf({ rows, layout, qtyCol, useQty, maxLabels = Infinity }) {
  if (!layout.fits) {
    throw new Error('The text does not fit this label. Go back and remove some fields.')
  }

  const { width, height, sheet } = layout.dimensions
  const page = sheet ? A4 : { width, height }
  const doc = new jsPDF({
    orientation: page.width >= page.height ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [page.width, page.height],
  })

  const expandedRows = expandRows(rows, qtyCol, useQty, maxLabels)

  // On a roll, page 1 is the blank calibration page. Sheets have none: it would waste stickers.
  let previousRow = null
  let elements = []
  let images = new Map()

  expandedRows.forEach((row, index) => {
    if (row !== previousRow) {
      elements = layoutLabel(layout, row)
      if (!elements.some((el) => el.type === 'barcode' || el.type === 'matrix')) {
        throw new Error(`No barcode can be made from "${row[layout.barcodeCol] ?? ''}". Fix or exclude that row.`)
      }
      images = new Map(elements.filter((el) => el.type === 'barcode').map((el) => [el, renderBarcode(el)]))
      previousRow = row
    }

    let origin = { x: 0, y: 0 }
    if (sheet) {
      const slot = (sheet.startAt - 1 + index) % stickersPerSheet(sheet)
      if (slot === 0 && index > 0) doc.addPage([page.width, page.height])
      origin = stickerPosition(layout.dimensions, sheet, slot)
    } else {
      doc.addPage([page.width, page.height])
    }

    elements.forEach((el) => {
      if (el.type === 'text') {
        doc.setFontSize(el.fontSize)
        doc.setFont('helvetica', el.fontWeight)
        doc.text(el.text, origin.x + el.x, origin.y + el.y)
      } else if (el.type === 'matrix') {
        // 2D code as filled rectangles: sharp on any printer
        doc.setFillColor(0, 0, 0)
        darkRuns(el.dark).forEach((r) => {
          doc.rect(origin.x + el.x + r.x * el.module, origin.y + el.y + r.y * el.module, r.w * el.module, el.module, 'F')
        })
      } else {
        doc.addImage(images.get(el), 'PNG', origin.x + el.x, origin.y + el.y, el.width, el.height, undefined, 'FAST')
      }
    })
  })

  return { doc, labelCount: expandedRows.length, rowCount: rows.length }
}
