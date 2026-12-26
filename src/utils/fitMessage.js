/** Why a layout cannot print, in plain words. */
export function fitMessage(layout, labelName) {
  if (!layout) return null
  if (layout.badGs1) {
    const { row, column, value, reason } = layout.badGs1
    const what = value ? `"${value}" in ${labelName(column)}` : labelName(column)
    return `Row ${row}: ${what} ${reason}. Fix that row in your spreadsheet, or remove it.`
  }
  if (layout.codeProblem) return layout.codeProblem
  if (layout.badBarcode !== null && layout.badBarcode !== undefined) {
    return layout.badBarcode
      ? `"${layout.badBarcode}" cannot be made into this type of barcode. Change the barcode type, or fix that row in your spreadsheet.`
      : 'A row has no barcode number. Fix or remove that row in your spreadsheet.'
  }
  if (layout.fits) return null
  const { width, height } = layout.dimensions
  if (!layout.removeFields) return `A barcode that scans does not fit on a ${width} × ${height} mm label. Pick a bigger size.`
  const names = layout.removeFields.map((c) => labelName(c))
  const list = names.length < 2 ? names.join('') : `${names.slice(0, -1).join(', ')} and ${names.at(-1)}`
  return `The text does not fit on a ${width} × ${height} mm label. Turn off ${list}, or pick a bigger size.`
}
