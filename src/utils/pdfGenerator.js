import { jsPDF } from 'jspdf'
import { layoutLabel } from './layoutEngine'
import { renderBarcode } from './barcodeRender'

function copiesOf(row, qtyCol, useQty) {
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

  const { width, height } = layout.dimensions
  const doc = new jsPDF({
    orientation: width >= height ? 'landscape' : 'portrait',
    unit: 'mm',
    format: [width, height],
  })

  const expandedRows = expandRows(rows, qtyCol, useQty, maxLabels)

  // Page 1 is the blank calibration page
  let previousRow = null
  let elements = []
  let barcodeImage = null

  expandedRows.forEach((row) => {
    if (row !== previousRow) {
      elements = layoutLabel(layout, row)
      const barcode = elements.find((el) => el.type === 'barcode')
      if (!barcode) {
        throw new Error(`No barcode can be made from "${row[layout.barcodeCol] ?? ''}". Fix or exclude that row.`)
      }
      barcodeImage = renderBarcode(barcode)
      previousRow = row
    }

    doc.addPage([width, height])
    elements.forEach((el) => {
      if (el.type === 'text') {
        doc.setFontSize(el.fontSize)
        doc.setFont('helvetica', el.fontWeight)
        doc.text(el.text, el.x, el.y)
      } else {
        doc.addImage(barcodeImage, 'PNG', el.x, el.y, el.width, el.height, undefined, 'FAST')
      }
    })
  })

  return { doc, labelCount: expandedRows.length, rowCount: rows.length }
}
