// GS1 data for 2D barcodes: the product number (GTIN) plus optional batch,
// dates and serial number, turned into what goes inside the code.
//
//   GS1 DataMatrix      holds an element string: (01)09506000134352(17)270131(10)AB12
//   GS1 Digital Link QR holds a web address:     https://id.gs1.org/01/09506000134352/10/AB12?17=270131
//
// Nothing here talks to GS1 or any server. The web address is only printed.

import { hasValidCheckDigit } from './checkDigit.js'

export const DEFAULT_DOMAIN = 'https://id.gs1.org'

/** Extra data a 2D code can carry, in the order GS1 lists it in a code. */
export const GS1_FIELDS = [
  { key: 'bestBefore', ai: '15', name: 'Best before date', kind: 'date' },
  { key: 'expiry', ai: '17', name: 'Expiry date', kind: 'date' },
  { key: 'lot', ai: '10', name: 'Batch or lot number', kind: 'text' },
  { key: 'serial', ai: '21', name: 'Serial number', kind: 'text' },
]

// GS1 Application Identifier text: up to 20 of these characters, no spaces
const AI_TEXT_RE = /^[A-Za-z0-9!"%&'()*+,\-./:;<=>?_]{1,20}$/
const AI_TEXT_CHAR_RE = /[A-Za-z0-9!"%&'()*+,\-./:;<=>?_]/

// ------------------------------------------------------------------ GTIN

/**
 * The product number as 14 digits.
 * @returns {{ gtin: string } | { error: string }}
 */
export function normalizeGtin(value) {
  const v = String(value ?? '').trim()
  if (!v) return { error: 'has no product number' }
  if (!/^\d+$/.test(v)) return { error: 'is not a product number: digits only' }
  if (![8, 12, 13, 14].includes(v.length)) return { error: `has ${v.length} digits: a GTIN has 8, 12, 13 or 14` }
  if (!hasValidCheckDigit(v)) return { error: 'has a wrong check digit (the last digit)' }
  return { gtin: v.padStart(14, '0') }
}

/** In-store numbers (prefix 2): fine on your own tills, unknown to everyone else. */
export function isInStoreGtin(gtin14) {
  const g = String(gtin14)
  if (g.startsWith('000000')) return g[6] === '0' || g[6] === '2' // GTIN-8 prefixes 0 and 2
  if (g.startsWith('00')) return g[2] === '2' || g[2] === '4' // GTIN-12 prefixes 2 and 4
  return g[0] === '0' && g[1] === '2' // GTIN-13 prefixes 20 to 29
}

/**
 * The 1D barcode that carries the same number, for dual marking:
 * EAN-8, UPC-A, EAN-13, or ITF-14 for outer cartons.
 */
export function linearForGtin(gtin14) {
  if (gtin14.startsWith('000000')) return { type: 'ean8', value: gtin14.slice(6) }
  if (gtin14.startsWith('00')) return { type: 'upca', value: gtin14.slice(2) }
  if (gtin14.startsWith('0')) return { type: 'ean13', value: gtin14.slice(1) }
  return { type: 'itf14', value: gtin14 }
}

// ------------------------------------------------------------------ dates

const MONTHS = ['jan', 'feb', 'mar', 'apr', 'may', 'jun', 'jul', 'aug', 'sep', 'oct', 'nov', 'dec']
const MONTH_NAMES = ['January', 'February', 'March', 'April', 'May', 'June', 'July', 'August', 'September', 'October', 'November', 'December']

const fullYear = (y) => (y.length === 2 ? 2000 + Number(y) : Number(y))

function daysIn(year, month) {
  return new Date(Date.UTC(year, month, 0)).getUTCDate()
}

function ymd(year, month, day) {
  if (!(year >= 2000 && year <= 2099)) return null
  if (!(month >= 1 && month <= 12)) return null
  // Day 00 means "end of the month" in GS1 dates
  if (!(day >= 0 && day <= daysIn(year, month))) return null
  return { year, month, day }
}

/** Numbers split by / - . or spaces, e.g. "31/01/2027" → ['31', '01', '2027'] */
const numericParts = (v) => (/^\d{1,4}[/.\-\s]\d{1,2}[/.\-\s]\d{1,4}$/.test(v) ? v.split(/[/.\-\s]/) : null)

/**
 * Whether ambiguous dates in a column are day first (31/01/2027) or month
 * first (01/31/2027). Any value with a first part over 12 settles it as day
 * first, a second part over 12 as month first. Otherwise null: not settled.
 */
export function detectDayFirst(values) {
  let dayFirst = false
  let monthFirst = false
  for (const raw of values) {
    const p = numericParts(String(raw ?? '').trim())
    if (!p || p[0].length === 4) continue
    if (Number(p[0]) > 12) dayFirst = true
    if (Number(p[1]) > 12) monthFirst = true
  }
  if (dayFirst && !monthFirst) return true
  if (monthFirst && !dayFirst) return false
  return null
}

/**
 * A date from a spreadsheet cell as GS1 YYMMDD.
 * Reads 2027-01-31, 31/01/2027 (or 01/31/2027 with dayFirst false),
 * 31 Jan 2027, Jan 2027 (end of month), and 270131.
 * @returns {{ yymmdd: string, date: object } | { error: string }}
 */
export function parseGs1Date(value, dayFirst = true) {
  const v = String(value ?? '').trim()
  if (!v) return { error: 'empty' }
  let d = null

  if (/^\d{6}$/.test(v)) {
    d = ymd(2000 + Number(v.slice(0, 2)), Number(v.slice(2, 4)), Number(v.slice(4, 6)))
  } else if (/^\d{8}$/.test(v)) {
    d = ymd(Number(v.slice(0, 4)), Number(v.slice(4, 6)), Number(v.slice(6, 8)))
  } else if (numericParts(v)) {
    const [a, b, c] = numericParts(v)
    if (a.length === 4) d = ymd(Number(a), Number(b), Number(c))
    else if (c.length === 4 || c.length === 2) {
      d = dayFirst ? ymd(fullYear(c), Number(b), Number(a)) : ymd(fullYear(c), Number(a), Number(b))
    }
  } else {
    const m = v.toLowerCase().match(/^(?:(\d{1,2})(?:st|nd|rd|th)?[\s\-.]+)?([a-z]{3})[a-z]*\.?[\s\-.,]+(\d{2}|\d{4})$/)
    if (m && MONTHS.includes(m[2])) d = ymd(fullYear(m[3]), MONTHS.indexOf(m[2]) + 1, m[1] ? Number(m[1]) : 0)
  }

  if (!d) return { error: 'is not a date this app can read' }
  const pad = (n) => String(n).padStart(2, '0')
  return { yymmdd: `${pad(d.year % 100)}${pad(d.month)}${pad(d.day)}`, date: d }
}

/** "31 January 2027", or "End of January 2027" for day 00. */
export function describeDate({ year, month, day }) {
  return day === 0 ? `End of ${MONTH_NAMES[month - 1]} ${year}` : `${day} ${MONTH_NAMES[month - 1]} ${year}`
}

// ------------------------------------------------------------------ text

/** Batch and serial numbers: up to 20 GS1 characters, no spaces. */
export function checkAiText(value) {
  const v = String(value ?? '').trim()
  if (!v) return { error: 'empty' }
  if (v.length > 20) return { error: `is ${v.length} characters: GS1 allows 20` }
  if (!AI_TEXT_RE.test(v)) {
    const bad = [...new Set([...v].filter((c) => !AI_TEXT_CHAR_RE.test(c)))]
    const names = bad.map((c) => (c === ' ' ? 'spaces' : `"${c}"`)).join(', ')
    return { error: `has ${names}, which GS1 codes cannot hold` }
  }
  return { text: v }
}

// ------------------------------------------------------------------ one row

/**
 * The GS1 data for one row.
 * @param {object} row
 * @param {string} gtinCol    column with the product numbers
 * @param {object} gs1        { lot, expiry, bestBefore, serial, dayFirst }: column names or null
 * @returns {{ parts: object, problem: null } | { parts: null, problem: { column, value, reason } }}
 *   parts: { gtin, bestBefore, expiry, lot, serial }, each a string or undefined
 */
export function gs1PartsForRow(row, gtinCol, gs1 = {}) {
  const gtin = normalizeGtin(row[gtinCol])
  if (gtin.error) return { parts: null, problem: { column: gtinCol, value: String(row[gtinCol] ?? ''), reason: gtin.error } }

  const parts = { gtin: gtin.gtin }
  for (const f of GS1_FIELDS) {
    const col = gs1[f.key]
    if (!col) continue
    const raw = String(row[col] ?? '').trim()
    if (!raw) continue // an empty cell just leaves that data out
    const result = f.kind === 'date' ? parseGs1Date(raw, gs1.dayFirst !== false) : checkAiText(raw)
    if (result.error) return { parts: null, problem: { column: col, value: raw, reason: result.error } }
    parts[f.key] = f.kind === 'date' ? result.yymmdd : result.text
  }
  return { parts, problem: null }
}

/** For GS1 DataMatrix: fixed-length data first, so the code needs fewer separators. */
export function elementString(parts) {
  let s = `(01)${parts.gtin}`
  for (const f of GS1_FIELDS) if (parts[f.key]) s += `(${f.ai})${parts[f.key]}`
  return s
}

/** "https://shop.example", "shop.example/" → "https://shop.example". null when it is not a web address. */
export function normalizeDomain(input) {
  let v = String(input ?? '').trim()
  if (!v) return DEFAULT_DOMAIN
  if (!/^https?:\/\//i.test(v)) v = `https://${v}`
  v = v.replace(/\/+$/, '')
  try {
    const url = new URL(v)
    if (!url.hostname.includes('.') || url.search || url.hash) return null
    return `${url.protocol}//${url.host.toLowerCase()}${url.pathname === '/' ? '' : url.pathname}`
  } catch {
    return null
  }
}

/**
 * For GS1 Digital Link QR. Batch and serial go in the path, after the GTIN;
 * dates go after the "?", as GS1 Digital Link lays them out.
 */
export function digitalLink(parts, domain = DEFAULT_DOMAIN) {
  const enc = (s) => encodeURIComponent(s).replace(/[!'()*]/g, (c) => `%${c.charCodeAt(0).toString(16).toUpperCase()}`)
  let uri = `${domain}/01/${parts.gtin}`
  if (parts.lot) uri += `/10/${enc(parts.lot)}`
  if (parts.serial) uri += `/21/${enc(parts.serial)}`
  const query = ['bestBefore', 'expiry']
    .filter((k) => parts[k])
    .map((k) => `${GS1_FIELDS.find((f) => f.key === k).ai}=${parts[k]}`)
  return query.length ? `${uri}?${query.join('&')}` : uri
}

/** The data under or beside a 2D code, one line per item: "(01) 09506000134352". */
export function hriLines(parts) {
  return [
    `(01) ${parts.gtin}`,
    ...GS1_FIELDS.filter((f) => parts[f.key]).map((f) => `(${f.ai}) ${parts[f.key]}`),
  ]
}

// ------------------------------------------------------------------ columns

const words = (h) => String(h).toLowerCase().split(/[^a-z0-9]+/).filter(Boolean)

/** Columns that look like batch, dates and serial numbers. */
export function detectGs1Columns(headers, exclude = []) {
  const pool = headers.filter((h) => !exclude.includes(h))
  const find = (test) => pool.find((h) => test(String(h).toLowerCase(), words(h))) ?? null
  const bestBefore = find((h, w) => /best\s*before|best\s*by/.test(h) || w.includes('bbd') || w.includes('bbe'))
  return {
    lot: find((h, w) => w.includes('lot') || w.includes('batch')),
    expiry: find((h, w) => h !== String(bestBefore).toLowerCase() && (w.some((x) => x.startsWith('expir')) || w.includes('exp') || /use\s*by/.test(h))),
    bestBefore,
    serial: find((h, w) => w.includes('serial') || (w.includes('sn') && w.length <= 2)),
  }
}
