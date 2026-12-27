import * as XLSX from 'xlsx'
import { decodeFileBuffer } from './decodeFileBuffer'

/**
 * Read a spreadsheet in the browser. Nothing is uploaded.
 * @returns {{ headers: string[], rows: object[] }}
 * @throws Error with `reason` 'empty' or 'unreadable'
 */
export function parseSpreadsheet(buffer) {
  let json
  try {
    // Text formats are decoded here so SheetJS never guesses cp1252
    const decoded = decodeFileBuffer(buffer)
    const workbook = decoded.mode === 'binary'
      ? XLSX.read(decoded.data, { type: 'array', raw: false })
      : XLSX.read(decoded.data, { type: 'string', raw: false })
    const sheet = workbook.Sheets[workbook.SheetNames[0]]
    // raw:false forces formatted text so leading zeros, scientific-notation
    // strings and long numerics survive as literal strings
    json = XLSX.utils.sheet_to_json(sheet, { defval: '', raw: false })
  } catch (err) {
    throw Object.assign(new Error(`This file could not be read: ${err.message}`), { reason: 'unreadable' })
  }
  if (!json?.length) {
    throw Object.assign(new Error('This file has no rows of data.'), { reason: 'empty' })
  }
  return { headers: Object.keys(json[0]), rows: json }
}

export function readFile(file) {
  return new Promise((resolve, reject) => {
    const reader = new FileReader()
    reader.onload = (e) => {
      try {
        resolve(parseSpreadsheet(e.target.result))
      } catch (err) {
        reject(err)
      }
    }
    reader.onerror = () => reject(Object.assign(new Error('This file could not be opened.'), { reason: 'unreadable' }))
    reader.readAsArrayBuffer(file)
  })
}

/** Built-in sample files, served from this site. */
export async function loadSample(filename) {
  const res = await fetch(`${import.meta.env.BASE_URL}samples/${filename}`)
  if (!res.ok) throw new Error('The sample file could not be loaded.')
  return { ...parseSpreadsheet(await res.arrayBuffer()), isSample: true }
}

/** Download rows as .xlsx, made in the browser. */
export function downloadXlsx(rows, filename) {
  const ws = XLSX.utils.json_to_sheet(rows)
  const wb = XLSX.utils.book_new()
  XLSX.utils.book_append_sheet(wb, ws, 'Sheet1')
  const out = XLSX.write(wb, { bookType: 'xlsx', type: 'array' })
  const blob = new Blob([out], { type: 'application/vnd.openxmlformats-officedocument.spreadsheetml.sheet' })
  const url = URL.createObjectURL(blob)
  const a = document.createElement('a')
  a.href = url
  a.download = filename
  document.body.appendChild(a)
  a.click()
  document.body.removeChild(a)
  URL.revokeObjectURL(url)
}
