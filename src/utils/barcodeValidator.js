// Pre-flight validation for barcode values pulled from a user spreadsheet.
//
// Two severities:
//   BLOCKED - the value cannot produce a scannable barcode. Generation is
//             refused until the row is excluded.
//   WARNED  - the value will encode, but something about it is likely to
//             bite the user at the POS. Never fixed silently: the caller
//             must confirm each row. A trailing space may genuinely be part
//             of the value stored in the POS database, so trimming it
//             without asking would break the lookup it was meant to fix.
//
// Every pattern below uses \u escapes on purpose - the characters this module
// hunts for are invisible, and literal ones in the source cannot be reviewed.

import { checkDigit, hasValidCheckDigit } from './checkDigit.js'

const ZERO_WIDTH_CHARS = ['\u200B', '\u200C', '\u200D', '\uFEFF']

// Alternation rather than a character class: U+200D is a joiner, and linters
// rightly flag it inside a class as ambiguous with emoji sequences.
const ZERO_WIDTH_RE = /\u200B|\u200C|\u200D|\uFEFF/
const ZERO_WIDTH_RE_G = /\u200B|\u200C|\u200D|\uFEFF/g
const NBSP_RE = /\u00A0/
const NBSP_RE_G = /\u00A0/g
const SMART_RE = /[\u2018\u2019\u201C\u201D\u2013\u2014]/
const SMART_RE_G = /[\u2018\u2019\u201C\u201D\u2013\u2014]/g
// ASCII 0-31 except 9 (tab) and 10 (line feed), which surface as whitespace instead.
// Matching control characters is the whole point of this rule, hence the disable.
// eslint-disable-next-line no-control-regex
const CONTROL_RE = /[\u0000-\u0008\u000B-\u001F]/
// eslint-disable-next-line no-control-regex
const CONTROL_RE_G = /[\u0000-\u0008\u000B-\u001F]/g
const SCIENTIFIC_RE = /^\d+\.?\d*[eE]\+?\d+$/
const CODE39_RE = /^[0-9A-Z \-.$/+%]*$/

const SMART_MAP = {
  '\u2018': "'",
  '\u2019': "'",
  '\u201C': '"',
  '\u201D': '"',
  '\u2013': '-',
  '\u2014': '-',
}

/**
 * Strip every issue that has a mechanical fix. Used both as the proposed
 * row-level fix and as the basis for structural checks, so a stray
 * non-breaking space surfaces as a fixable warning rather than an
 * unexplained "invalid character" block.
 */
export function normalizeValue(raw) {
  return String(raw ?? '')
    .replace(ZERO_WIDTH_RE_G, '')
    .replace(NBSP_RE_G, ' ')
    .replace(SMART_RE_G, (c) => SMART_MAP[c])
    .replace(CONTROL_RE_G, '')
    .trim()
}

/**
 * The single fix offered for a row, covering every fixable warning on it at
 * once. Returns the raw value unchanged when nothing is mechanically fixable
 * (scientific notation and long numerics are flagged for review, not rewritten).
 */
export function proposedFixForRow(raw, symbology) {
  const normalized = normalizeValue(raw)
  if (lostLeadingZero(normalized, symbology)) return `0${normalized}`
  if (TWO_D.includes(symbology) && /^\d+$/.test(normalized) && gs1LostLeadingZero(normalized)) return `0${normalized}`
  return symbology === 'code39' ? normalized.toUpperCase() : normalized
}

/** Render invisible characters so the user can see what is actually in the cell. */
export function toDisplayValue(raw) {
  const str = String(raw ?? '')
  const lead = (str.match(/^ +/) || [''])[0].length
  const trail = (str.match(/ +$/) || [''])[0].length

  let out = ''
  for (let i = 0; i < str.length; i++) {
    const ch = str[i]
    const code = str.charCodeAt(i)
    const isEdgeSpace = ch === ' ' && (i < lead || i >= str.length - trail)

    if (isEdgeSpace) out += '·'
    else if (code === 0x00a0) out += '⎵'
    else if (ZERO_WIDTH_CHARS.includes(ch)) out += '[ZWS]'
    else if (ch === '\t') out += '[TAB]'
    else if (ch === '\n' || ch === '\r') out += '⏎'
    else if (code < 32) out += `[0x${code.toString(16).toUpperCase().padStart(2, '0')}]`
    else out += ch
  }
  return out
}

// Formats that must have every digit. A missing check digit can be worked out,
// but a missing leading zero looks exactly the same, so that case is asked about.
const FULL_LENGTH = {
  ean8: { name: 'EAN-8', digits: 8 },
  itf14: { name: 'ITF-14', digits: 14 },
}

// 2D GS1 codes: the column holds GTINs. The same GTIN on several rows is
// normal there (one row per batch or serial number), so it is not a duplicate.
const TWO_D = ['gs1dm', 'gs1qr']

/** A UPC-A or EAN-8 whose leading 0 the spreadsheet dropped (11 or 7 digits). */
function gs1LostLeadingZero(normalized) {
  return (normalized.length === 11 || normalized.length === 7) && hasValidCheckDigit(`0${normalized}`)
}

/** True when a number one digit short is already valid once a leading 0 is put back. */
function lostLeadingZero(normalized, symbology) {
  const format = FULL_LENGTH[symbology]
  return Boolean(format) && /^\d+$/.test(normalized)
    && normalized.length === format.digits - 1 && hasValidCheckDigit(`0${normalized}`)
}

function entry(rowIndex, rawValue, rule, message, proposedFix) {
  return {
    rowIndex,
    rawValue,
    displayValue: toDisplayValue(rawValue),
    rule,
    message,
    proposedFix,
  }
}

function plural(n) {
  return n === 1 ? '' : 's'
}

function quoteList(chars) {
  return [...new Set(chars)].map((c) => `"${c}"`).join(', ')
}

/** Structural checks - run against the normalized value. */
function findBlockingIssue(rowIndex, raw, normalized, symbology) {
  if (normalized === '') {
    return entry(rowIndex, raw, 'EMPTY', 'Value is empty or only whitespace', null)
  }

  if (symbology === 'ean13') {
    if (!/^\d{12,13}$/.test(normalized)) {
      const nonDigits = normalized.replace(/\d/g, '')
      const msg = nonDigits.length > 0
        ? `EAN-13 allows digits only - found non-digit character${plural(nonDigits.length)}: ${quoteList([...nonDigits])}`
        : `EAN-13 needs exactly 12 or 13 digits - this has ${normalized.length}`
      return entry(rowIndex, raw, 'EAN13_FORMAT', msg, null)
    }
    if (normalized.length === 13 && !hasValidCheckDigit(normalized)) {
      const correct = checkDigit(normalized.slice(0, 12))
      return entry(rowIndex, raw, 'EAN13_CHECKSUM',
        `Check digit is wrong - should be ${correct}, not ${normalized[12]}`,
        normalized.slice(0, 12) + correct)
    }
  }

  if (symbology === 'upca') {
    if (!/^\d{11,12}$/.test(normalized)) {
      const nonDigits = normalized.replace(/\d/g, '')
      const msg = nonDigits.length > 0
        ? `UPC-A allows digits only - found non-digit character${plural(nonDigits.length)}: ${quoteList([...nonDigits])}`
        : `UPC-A needs exactly 11 or 12 digits - this has ${normalized.length}`
      return entry(rowIndex, raw, 'UPCA_FORMAT', msg, null)
    }
    if (normalized.length === 12 && !hasValidCheckDigit(normalized)) {
      const correct = checkDigit(normalized.slice(0, 11))
      return entry(rowIndex, raw, 'UPCA_CHECKSUM',
        `Check digit is wrong - should be ${correct}, not ${normalized[11]}`,
        normalized.slice(0, 11) + correct)
    }
  }

  const full = FULL_LENGTH[symbology]
  if (full) {
    const { name, digits } = full
    const rule = symbology.toUpperCase()
    if (!/^\d+$/.test(normalized) || normalized.length < digits - 1 || normalized.length > digits) {
      const nonDigits = normalized.replace(/\d/g, '')
      const msg = nonDigits.length > 0
        ? `${name} allows digits only - found non-digit character${plural(nonDigits.length)}: ${quoteList([...nonDigits])}`
        : `${name} needs exactly ${digits} digits, or ${digits - 1} without the check digit - this has ${normalized.length}`
      return entry(rowIndex, raw, `${rule}_FORMAT`, msg, null)
    }
    if (normalized.length === digits && !hasValidCheckDigit(normalized)) {
      const correct = checkDigit(normalized.slice(0, -1))
      return entry(rowIndex, raw, `${rule}_CHECKSUM`,
        `Check digit is wrong - should be ${correct}, not ${normalized.slice(-1)}`,
        normalized.slice(0, -1) + correct)
    }
  }

  if (TWO_D.includes(symbology)) {
    if (/^\d+$/.test(normalized) && gs1LostLeadingZero(normalized)) return null // a warning offers the fix
    if (!/^\d+$/.test(normalized) || ![8, 12, 13, 14].includes(normalized.length)) {
      const nonDigits = normalized.replace(/\d/g, '')
      const msg = nonDigits.length > 0
        ? `A GTIN allows digits only - found non-digit character${plural(nonDigits.length)}: ${quoteList([...nonDigits])}`
        : `A GTIN has 8, 12, 13 or 14 digits - this has ${normalized.length}`
      return entry(rowIndex, raw, 'GTIN_FORMAT', msg, null)
    }
    if (!hasValidCheckDigit(normalized)) {
      const correct = checkDigit(normalized.slice(0, -1))
      return entry(rowIndex, raw, 'GTIN_CHECKSUM',
        `Check digit is wrong - should be ${correct}, not ${normalized.slice(-1)}`,
        normalized.slice(0, -1) + correct)
    }
  }

  if (symbology === 'code39') {
    const upper = normalized.toUpperCase()
    if (!CODE39_RE.test(upper)) {
      const bad = [...upper].filter((c) => !CODE39_RE.test(c))
      return entry(rowIndex, raw, 'CODE39_INVALID',
        `Code 39 cannot encode ${quoteList(bad)} - allowed: 0-9 A-Z space - . $ / + %`, null)
    }
  }

  if (symbology === 'code128') {
    const bad = [...normalized].filter((c) => c.charCodeAt(0) > 127)
    if (bad.length > 0) {
      return entry(rowIndex, raw, 'CODE128_INVALID',
        `Code 128 cannot encode non-ASCII character${plural(bad.length)} ${quoteList(bad)}`, null)
    }
  }

  return null
}

/** Cosmetic / invisible-character checks - run against the raw value. */
function findWarnings(rowIndex, raw, normalized, symbology) {
  const warnings = []
  const str = String(raw ?? '')

  if (str !== str.trim()) {
    warnings.push(entry(rowIndex, raw, 'WHITESPACE',
      'Leading or trailing whitespace - scanners encode it, but your POS lookup may not expect it',
      normalized))
  }
  if (NBSP_RE.test(str)) {
    warnings.push(entry(rowIndex, raw, 'NBSP',
      'Contains a non-breaking space (U+00A0), usually pasted from a web page or Word',
      normalized))
  }
  if (ZERO_WIDTH_RE.test(str)) {
    warnings.push(entry(rowIndex, raw, 'ZERO_WIDTH',
      'Contains zero-width characters that are invisible in your spreadsheet',
      normalized))
  }
  if (SMART_RE.test(str)) {
    warnings.push(entry(rowIndex, raw, 'SMART_PUNCTUATION',
      'Contains smart quotes or dashes - autocorrect usually causes this',
      normalized))
  }
  if (SCIENTIFIC_RE.test(str)) {
    warnings.push(entry(rowIndex, raw, 'SCIENTIFIC_NOTATION',
      'Looks like scientific notation - confirm this is the literal barcode and not a number your spreadsheet reformatted',
      null))
  }
  if (/^\d{16,}$/.test(str)) {
    warnings.push(entry(rowIndex, raw, 'LONG_NUMERIC',
      `${str.length}-digit number - long numerics are easily rounded by spreadsheet software, so check it against the source`,
      null))
  }
  if (lostLeadingZero(normalized, symbology)) {
    const { name, digits } = FULL_LENGTH[symbology]
    warnings.push(entry(rowIndex, raw, 'LEADING_ZERO',
      `Only ${normalized.length} of ${digits} digits - your spreadsheet probably dropped a 0 from the front of this ${name}. Accept the fix to put it back, or keep it to add a check digit to the end instead`,
      `0${normalized}`))
  }
  if (TWO_D.includes(symbology) && /^\d+$/.test(normalized) && gs1LostLeadingZero(normalized)) {
    warnings.push(entry(rowIndex, raw, 'LEADING_ZERO',
      `Only ${normalized.length} digits - your spreadsheet probably dropped a 0 from the front of this ${normalized.length === 11 ? 'UPC-A' : 'EAN-8'}. Accept the fix to put it back`,
      `0${normalized}`))
  }
  if (symbology === 'code39' && /[a-z]/.test(str)) {
    warnings.push(entry(rowIndex, raw, 'CODE39_LOWERCASE',
      'Code 39 only supports uppercase - the encoded barcode will differ from your spreadsheet',
      normalized.toUpperCase()))
  }
  if (CONTROL_RE.test(str)) {
    warnings.push(entry(rowIndex, raw, 'CONTROL_CHAR',
      'Control characters can cause scanners to inject keystrokes or submit POS forms',
      normalized))
  }

  return warnings
}

/**
 * Rows that share a value, grouped. Comparison is on the normalized value:
 * two rows differing only by a trailing space would scan identically at the
 * till. Empty values are not treated as duplicates of each other - they are
 * their own problem, reported as EMPTY.
 *
 * Shared by both entry points: the barcode-column gate and the generator's
 * source-column check.
 *
 * @param {string[]} values  value per row, in row order
 * @returns {{ value: string, rows: number[] }[]}  only groups of 2 or more
 */
export function findDuplicateGroups(values) {
  const list = Array.isArray(values) ? values : []
  const groups = new Map()

  list.forEach((raw, i) => {
    const norm = normalizeValue(raw)
    if (norm === '') return
    if (!groups.has(norm)) groups.set(norm, [])
    groups.get(norm).push(i)
  })

  const out = []
  groups.forEach((rows, value) => {
    if (rows.length > 1) out.push({ value, rows })
  })
  return out
}

/**
 * @param {string[]} values     barcode column value per row, in row order
 * @param {string} symbology    one of: ean13 | ean8 | upca | itf14 | code128 | code39 | gs1dm | gs1qr
 * @returns {{ blocked: object[], warned: object[], clean: number[] }}
 */
export function validateBarcodeData(values, symbology) {
  const list = Array.isArray(values) ? values : []
  const normalized = list.map((v) => normalizeValue(v))

  // rowIndex -> how many rows share this value
  const dupSize = new Map()
  if (!TWO_D.includes(symbology)) {
    findDuplicateGroups(list).forEach(({ rows }) => {
      rows.forEach((r) => dupSize.set(r, rows.length))
    })
  }

  const blocked = []
  const warned = []
  const clean = []

  list.forEach((raw, i) => {
    const norm = normalized[i]
    const rowBlocked = []

    const structural = findBlockingIssue(i, raw, norm, symbology)
    if (structural) rowBlocked.push(structural)

    if (dupSize.has(i)) {
      rowBlocked.push(entry(i, raw, 'DUPLICATE',
        `This barcode appears on ${dupSize.get(i)} rows - duplicates make stock items indistinguishable at the till`, null))
    }

    const rowWarnings = findWarnings(i, raw, norm, symbology)

    if (rowBlocked.length > 0) blocked.push(...rowBlocked)
    if (rowWarnings.length > 0) warned.push(...rowWarnings)
    if (rowBlocked.length === 0 && rowWarnings.length === 0) clean.push(i)
  })

  return { blocked, warned, clean }
}
