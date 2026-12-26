import { useCallback, useEffect, useMemo, useState } from 'react'
import AppHeader from './components/AppHeader'
import SplashModal from './components/SplashModal'
import ValidationGate from './components/ValidationGate'
import DuplicateSourceGate from './components/DuplicateSourceGate'
import LandingScreen from './screens/LandingScreen'
import BarcodesScreen from './screens/BarcodesScreen'
import FieldsScreen from './screens/FieldsScreen'
import SizeScreen from './screens/SizeScreen'
import LayoutScreen from './screens/LayoutScreen'
import DownloadScreen from './screens/DownloadScreen'
import { copiesOf, countLabels, generateLabelPdf } from './utils/pdfGenerator'
import { FREE_LIMIT, recordLabels, remainingLabels } from './utils/usageLimiter'
import { SHEET_PRESETS, sheetProblem, sheetsNeeded, stickersPerSheet } from './utils/labelSheet'
import { findDuplicateGroups, validateBarcodeData } from './utils/barcodeValidator'
import { generateAllBarcodes } from './utils/barcodeGenerator'
import { detectBarcodeColumn } from './utils/detectBarcodeColumn'
import { BARCODE_TYPES, IN_STORE_PREFIX, barcodeTypeName, isTwoD } from './utils/barcodeUtils'
import { DEFAULT_DOMAIN, detectDayFirst, detectGs1Columns, isInStoreGtin, linearForGtin, normalizeGtin } from './utils/gs1'
import { generateLayouts, LAYOUT_IDS } from './utils/layoutEngine'
import { downloadXlsx, loadSample, readFile } from './utils/loadSpreadsheet'
import {
  GENERATED_COL, columnLabel, detectRoles, detectSourceCol, findQtyCol, guessFormat, isImageCol, labelRows,
} from './utils/fieldRoles'
import { DEFAULT_ROLL, rollProblem } from './utils/rollSizes'
import { STEP } from './utils/steps'
import { track, countRange, fileType } from './utils/analytics'

const SPLASH_KEY = 'barcodeAuto_splashDismissed'
const COL_SAVE_KEY = 'barcodeAuto_columns'
const DIM_SAVE_KEY = 'barcodeAuto_dimensions'
const LAYOUT_SAVE_KEY = 'barcodeAuto_layout'
// Remembered barcode type for each path: { generate: 'ean13', existing: 'upca' }
const FORMAT_SAVE_KEY = 'barcodeAuto_format'
// 2D codes: { domain, dual } remembered between visits. Column choices come from each file.
const GS1_SAVE_KEY = 'barcodeAuto_gs1'

const SAMPLES = {
  need: { file: 'sample-need-barcodes.csv', path: 'needs barcodes' },
  have: { file: 'sample-have-barcodes.csv', path: 'has barcodes' },
}

const DEFAULT_SHEET = SHEET_PRESETS.find((p) => p.label.width === 63.5 && p.sheet.rows === 7)

function readJson(key) {
  try { return JSON.parse(localStorage.getItem(key)) ?? null } catch { return null }
}
function writeJson(key, value) {
  try { localStorage.setItem(key, JSON.stringify(value)) } catch { /* storage unavailable */ }
}

function initialSize() {
  const saved = readJson(DIM_SAVE_KEY) ?? {}
  const sticker = saved.sticker?.label && saved.sticker?.sheet ? saved.sticker : DEFAULT_SHEET
  return {
    useSheet: Boolean(saved.useSheet),
    roll: {
      width: saved.labelWidth || DEFAULT_ROLL.width,
      height: saved.labelHeight || DEFAULT_ROLL.height,
      gap: typeof saved.labelGap === 'number' ? saved.labelGap : DEFAULT_ROLL.gap,
    },
    sticker: { label: sticker.label, sheet: { ...sticker.sheet, startAt: 1 } },
    remember: true,
  }
}

function initialLayoutId() {
  const saved = readJson(LAYOUT_SAVE_KEY)?.selectedLayoutId
  return LAYOUT_IDS.includes(saved) ? saved : 'price-tag'
}

/** "EAN-13": the 1D barcode printed next to a 2D code, from the first good GTIN. */
function dualName(rows, col) {
  const first = rows.map((r) => normalizeGtin(r[col])).find((g) => g.gtin)
  return barcodeTypeName(first ? linearForGtin(first.gtin).type : 'ean13')
}

/** Normal / Bold / Large as the engine's two switches */
const toColumnStyles = (styles) => Object.fromEntries(
  Object.entries(styles).map(([col, v]) => [col, { isBold: v !== 'normal', isLarge: v === 'large' }]),
)

export default function App() {
  const [step, setStep] = useState(STEP.upload)
  const [reached, setReached] = useState(STEP.upload)
  const [data, setData] = useState(null)
  const [loading, setLoading] = useState(null)
  const [loadError, setLoadError] = useState(null)

  // Barcodes: { mode: 'generate', sourceCol, format } or { mode: 'existing', existingCol, format }
  const [bc, setBc] = useState(null)
  const [dupExcluded, setDupExcluded] = useState([])
  const [excludedRows, setExcludedRows] = useState([])
  const [barcodeFixes, setBarcodeFixes] = useState({})
  const [gate, setGate] = useState(null)
  // 2D codes: { lot, expiry, bestBefore, serial } columns, dayFirst, domain, dual
  const [gs1, setGs1] = useState(() => {
    const saved = readJson(GS1_SAVE_KEY) ?? {}
    return { dayFirst: true, domain: saved.domain || DEFAULT_DOMAIN, dual: saved.dual !== false }
  })

  const [selected, setSelected] = useState([])
  // true once the fields were dragged into an order: every layout then follows `selected`
  const [customOrder, setCustomOrder] = useState(false)
  const [styles, setStyles] = useState({})
  const [useQty, setUseQty] = useState(true)
  const [size, setSize] = useState(initialSize)
  const [layoutId, setLayoutId] = useState(initialLayoutId)

  const [generating, setGenerating] = useState(false)
  const [saved, setSaved] = useState(false)
  const [labelsLeft, setLabelsLeft] = useState(remainingLabels)
  const [showSplash, setShowSplash] = useState(() => localStorage.getItem(SPLASH_KEY) !== 'true')
  const [dark, setDark] = useState(() => localStorage.getItem('theme') !== 'light')

  useEffect(() => {
    document.documentElement.classList.toggle('dark', dark)
    try { localStorage.setItem('theme', dark ? 'dark' : 'light') } catch { /* storage unavailable */ }
  }, [dark])

  // Keep the counter right when labels are printed from another tab
  useEffect(() => {
    const refresh = () => setLabelsLeft(remainingLabels())
    window.addEventListener('storage', refresh)
    return () => window.removeEventListener('storage', refresh)
  }, [])

  useEffect(() => { window.scrollTo({ top: 0 }) }, [step])

  const goTo = useCallback((n) => {
    setStep(n)
    setReached((r) => Math.max(r, n))
  }, [])

  // ------------------------------------------------------------ barcode step

  const commit = useCallback((cfg, { dup = [], excluded = [], fixes = {} }, next) => {
    setBc(cfg)
    setDupExcluded(dup)
    setExcludedRows(excluded)
    setBarcodeFixes(fixes)
    setSaved(false)
    if (next !== undefined) goTo(next)
  }, [goTo])

  /** Run the duplicate or validation check for a barcode setup, then use it. */
  const applyConfig = useCallback((cfg, rows, { fromLoad = false, next } = {}) => {
    if (cfg.mode === 'generate') {
      const groups = findDuplicateGroups(rows.map((r) => r[cfg.sourceCol]))
      if (groups.length > 0) {
        setGate({ kind: 'dup', groups, cfg, fromLoad, next })
        return
      }
      track('barcodes_generated', { format: cfg.format, rows: countRange(rows.length), duplicates_found: false })
      commit(cfg, {}, next)
      return
    }
    const result = validateBarcodeData(rows.map((r) => String(r[cfg.existingCol] ?? '')), cfg.format)
    track('barcode_check', {
      format: cfg.format,
      result: result.blocked.length > 0 ? 'errors' : result.warned.length > 0 ? 'warnings' : 'clean',
    })
    if (result.blocked.length > 0 || result.warned.length > 0) {
      setGate({ kind: 'val', result, cfg, fromLoad, next })
      return
    }
    commit(cfg, {}, next)
  }, [commit])

  const loadData = useCallback((parsed) => {
    const { headers, rows } = parsed
    const existing = detectBarcodeColumn(headers, rows)
    const roles = detectRoles(headers, existing ? [existing] : [])

    // Fields: last time's choice when this file has every one of those columns
    // (same spreadsheet again), otherwise name, price and SKU. A partial match
    // would quietly drop fields, so it counts as a different file.
    const savedCols = readJson(COL_SAVE_KEY) ?? {}
    const usable = (h) => headers.includes(h) && h !== existing && !isImageCol(h)
    const savedList = savedCols.selectedColumns ?? []
    const sameFile = savedList.length > 0 && savedList.every(usable)
    let fields = sameFile ? savedList : [roles.name, roles.price, roles.sku].filter(Boolean)
    if (fields.length === 0) fields = headers.filter(usable).slice(0, 2)
    const defaults = {}
    if (roles.name && fields.includes(roles.name)) defaults[roles.name] = 'bold'
    if (roles.price && fields.includes(roles.price)) defaults[roles.price] = 'large'
    const savedStyles = sameFile
      ? Object.fromEntries(Object.entries(savedCols.styles ?? {}).filter(([c]) => fields.includes(c)))
      : {}

    // 2D codes: batch, dates and serial number columns, and how dates are written
    const gs1Cols = detectGs1Columns(headers, existing ? [existing] : [])
    const dateValues = [gs1Cols.expiry, gs1Cols.bestBefore].filter(Boolean).flatMap((c) => rows.map((r) => r[c]))
    const dayFirst = detectDayFirst(dateValues)
    setGs1((g) => ({ ...g, ...gs1Cols, dayFirst: dayFirst ?? true, dayFirstSettled: dayFirst !== null }))

    setData(parsed)
    setSelected([...new Set(fields)])
    setCustomOrder(sameFile && savedCols.customOrder === true)
    setStyles({ ...defaults, ...savedStyles })
    setUseQty(typeof savedCols.useQty === 'boolean' ? savedCols.useQty : true)
    setReached(STEP.upload)
    setSaved(false)
    setLoadError(null)

    const path = existing ? 'has barcodes' : 'needs barcodes'
    track('path_chosen', { path })
    // Barcode type: the remembered one when it suits this file, otherwise
    // EAN-13 for made barcodes, or the type the file's numbers look like
    const savedFormats = readJson(FORMAT_SAVE_KEY) ?? {}
    let cfg
    if (existing) {
      const values = rows.map((r) => String(r[existing] ?? ''))
      const keep = BARCODE_TYPES.some((t) => t.id === savedFormats.existing)
        && validateBarcodeData(values, savedFormats.existing).blocked.length === 0
      cfg = keep
        ? { mode: 'existing', existingCol: existing, format: savedFormats.existing }
        : { mode: 'existing', existingCol: existing, format: guessFormat(values), guessed: true }
    } else {
      const keep = BARCODE_TYPES.some((t) => t.id === savedFormats.generate && t.canGenerate)
      cfg = { mode: 'generate', sourceCol: detectSourceCol(headers, rows), format: keep ? savedFormats.generate : 'ean13' }
    }
    // Files that already have barcodes skip the Barcodes step
    applyConfig(cfg, rows, { fromLoad: true, next: existing ? STEP.fields : STEP.barcodes })
    return path
  }, [applyConfig])

  const handleFile = useCallback(async (file) => {
    if (!file) return
    setLoading('file')
    setLoadError(null)
    try {
      const parsed = await readFile(file)
      const path = loadData(parsed)
      track('file_loaded', { path, file_type: fileType(file), rows: countRange(parsed.rows.length), columns: parsed.headers.length })
    } catch (err) {
      track('file_rejected', { path: 'unknown', file_type: fileType(file), reason: err.reason ?? 'unreadable' })
      setLoadError(err.message)
    }
    setLoading(null)
  }, [loadData])

  const handleSample = useCallback(async (key) => {
    setLoading(key)
    setLoadError(null)
    try {
      const parsed = await loadSample(SAMPLES[key].file)
      track('sample_loaded', { path: SAMPLES[key].path })
      loadData(parsed)
    } catch (err) {
      setLoadError(err.message)
    }
    setLoading(null)
  }, [loadData])

  const startOver = useCallback(() => {
    setStep(STEP.upload)
    setReached(STEP.upload)
    setData(null)
    setBc(null)
    setGate(null)
    setDupExcluded([])
    setExcludedRows([])
    setBarcodeFixes({})
    setSaved(false)
  }, [])

  // Rows with their barcodes, as they leave the Barcodes step
  const job = useMemo(() => {
    if (!data || !bc) return null
    if (bc.mode === 'generate') {
      const drop = new Set(dupExcluded)
      const source = data.rows.filter((_, i) => !drop.has(i))
      return {
        rows: generateAllBarcodes(source, bc.sourceCol, bc.format),
        barcodeCol: GENERATED_COL,
        headers: [...data.headers.filter((h) => h !== GENERATED_COL), GENERATED_COL],
        code39Stripped: bc.format === 'code39' && source.some((r) => /[^A-Z0-9\-.$/%+\s]/i.test(String(r[bc.sourceCol] ?? ''))),
      }
    }
    const skip = new Set(excludedRows)
    const rows = []
    data.rows.forEach((row, i) => {
      if (skip.has(i)) return
      const fix = barcodeFixes[i]
      rows.push(fix !== undefined ? { ...row, [bc.existingCol]: fix } : row)
    })
    return { rows, barcodeCol: bc.existingCol, headers: data.headers, code39Stripped: false }
  }, [data, bc, dupExcluded, excludedRows, barcodeFixes])

  // Values that still cannot become a barcode (validation gate closed without fixing)
  const pendingIssues = useMemo(() => {
    if (!job || bc?.mode !== 'existing') return 0
    const { blocked } = validateBarcodeData(job.rows.map((r) => String(r[job.barcodeCol] ?? '')), bc.format)
    return new Set(blocked.map((b) => b.rowIndex)).size
  }, [job, bc])

  const duplicateCount = useMemo(() => {
    if (!job || bc?.mode !== 'generate') return 0
    return findDuplicateGroups(job.rows.map((r) => r[GENERATED_COL])).reduce((n, g) => n + g.rows.length, 0)
  }, [job, bc])

  // ------------------------------------------------------------ label setup

  const barcodeCol = job?.barcodeCol
  const roles = useMemo(() => (job ? detectRoles(job.headers, [job.barcodeCol]) : {}), [job])
  const columns = useMemo(
    () => (job ? job.headers.filter((h) => h !== job.barcodeCol && !isImageCol(h)) : []),
    [job],
  )
  const fields = useMemo(() => selected.filter((c) => columns.includes(c)), [selected, columns])
  const columnStyles = useMemo(() => toColumnStyles(styles), [styles])
  const qtyCol = job ? findQtyCol(job.headers) : null
  const printRows = useMemo(() => (job ? labelRows(job.rows, roles.price) : []), [job, roles.price])

  const sizeProblem = size.useSheet ? sheetProblem(size.sticker.label, size.sticker.sheet) : rollProblem(size.roll)
  const dimensions = useMemo(() => {
    if (size.useSheet) return { ...size.sticker.label, sheet: size.sticker.sheet }
    return { ...size.roll }
  }, [size])
  const engineDims = sizeProblem ? DEFAULT_ROLL : dimensions

  const layouts = useMemo(() => {
    if (!job) return []
    return generateLayouts({
      fields: [job.barcodeCol, ...fields],
      barcodeCol: job.barcodeCol,
      barcodeType: bc.format,
      columnStyles,
      dimensions: engineDims,
      rows: printRows,
      roles,
      fieldOrder: customOrder ? fields : undefined,
      gs1: isTwoD(bc.format) ? gs1 : undefined,
    })
  }, [job, bc, fields, columnStyles, engineDims, printRows, roles, customOrder, gs1])

  const chosenLayout = layouts.find((l) => l.id === layoutId)
  // Everywhere but the Layout step, fall back to a layout that fits
  const activeLayout = (chosenLayout?.fits ? chosenLayout : layouts.find((l) => l.fits)) ?? chosenLayout

  const totalLabels = useMemo(() => countLabels(printRows, qtyCol, useQty), [printRows, qtyCol, useQty])

  // Label n → its row, quantities included
  const starts = useMemo(() => {
    const out = []
    for (let i = 0, sum = 0; i < printRows.length; i++) {
      out.push(sum)
      sum += copiesOf(printRows[i], qtyCol, useQty)
    }
    return out
  }, [printRows, qtyCol, useQty])
  const rowForLabel = useCallback((n) => {
    let lo = 0
    let hi = starts.length - 1
    while (lo < hi) {
      const mid = Math.ceil((lo + hi) / 2)
      if (starts[mid] <= n) lo = mid
      else hi = mid - 1
    }
    return printRows[lo]
  }, [starts, printRows])

  // Labels made from the built-in samples are always free
  const isSample = Boolean(data?.isSample)
  const labelsAllowed = isSample ? Infinity : labelsLeft
  const downloadCount = Math.min(totalLabels, labelsAllowed)
  const sheet = dimensions.sheet
  const sheetCount = sheet && !sizeProblem ? sheetsNeeded(sheet, downloadCount) : 0

  // ------------------------------------------------------------ actions

  const toggleField = useCallback((col) => {
    setSelected((list) => (list.includes(col) ? list.filter((c) => c !== col) : [...list, col]))
    setStyles((s) => (s[col] ? s : { ...s, [col]: col === roles.price ? 'large' : 'normal' }))
  }, [roles.price])

  /** The fields dragged into a new order, top to bottom. */
  const reorderFields = useCallback((order) => {
    setSelected((list) => [...order.filter((c) => list.includes(c)), ...list.filter((c) => !order.includes(c))])
    setCustomOrder(true)
  }, [])

  const [savedFormats, setSavedFormats] = useState(() => readJson(FORMAT_SAVE_KEY) ?? {})
  const rememberFormat = useCallback((mode, format) => {
    setSavedFormats((all) => {
      const next = { ...all }
      if (format) next[mode] = format
      else delete next[mode]
      writeJson(FORMAT_SAVE_KEY, next)
      return next
    })
  }, [])

  /** A new barcode type from the picker. Runs the same checks as any barcode change. */
  const changeFormat = useCallback((format) => {
    if (!bc || !data || format === bc.format) return
    if (savedFormats[bc.mode]) rememberFormat(bc.mode, format)
    applyConfig({ ...bc, format, guessed: false }, data.rows)
  }, [bc, data, savedFormats, rememberFormat, applyConfig])

  /** Change part of the 2D code setup. The web address and dual marking are remembered. */
  const changeGs1 = useCallback((part) => {
    setGs1((g) => {
      const next = { ...g, ...part }
      writeJson(GS1_SAVE_KEY, { domain: next.domain, dual: next.dual })
      return next
    })
    setSaved(false)
  }, [])

  // In-store numbers (prefix 2) among the GTINs: they work on the shop's own tills only
  const inStoreCount = useMemo(() => {
    if (!job || !bc || !isTwoD(bc.format)) return 0
    return job.rows.filter((r) => {
      const g = normalizeGtin(r[job.barcodeCol])
      return g.gtin && isInStoreGtin(g.gtin)
    }).length
  }, [job, bc])

  const typePicker = bc && {
    value: bc.format,
    detected: bc.mode === 'existing' && data ? guessFormat(data.rows.map((r) => String(r[bc.existingCol] ?? ''))) : null,
    remember: savedFormats[bc.mode] === bc.format,
    onChange: changeFormat,
    onRemember: (on) => rememberFormat(bc.mode, on ? bc.format : null),
  }

  const saveSettings = useCallback(() => {
    writeJson(COL_SAVE_KEY, { selectedColumns: fields, customOrder, barcodeCol, barcodeType: bc?.format, useQty, styles })
    writeJson(LAYOUT_SAVE_KEY, { selectedLayoutId: activeLayout?.id })
    setSaved(true)
  }, [fields, customOrder, barcodeCol, bc, useQty, styles, activeLayout])

  const handleDownload = useCallback(() => {
    // Another tab may have used labels since this page last checked
    const left = remainingLabels()
    if (downloadCount === 0 || (!isSample && downloadCount > left)) {
      setLabelsLeft(left)
      return
    }
    setGenerating(true)
    // Let the button show its busy state before the PDF work blocks the page
    setTimeout(() => {
      try {
        const { doc, labelCount } = generateLabelPdf({ rows: printRows, layout: activeLayout, qtyCol, useQty, maxLabels: downloadCount })
        doc.save(`barcode-labels-${Date.now()}.pdf`)
        if (!isSample) {
          recordLabels(labelCount)
          setLabelsLeft(remainingLabels())
        }
        track('pdf_downloaded', { labels: countRange(labelCount), format: bc.format })
        saveSettings()
      } catch (err) {
        track('pdf_failed')
        alert('Error generating PDF: ' + err.message)
      }
      setGenerating(false)
    }, 30)
  }, [downloadCount, isSample, printRows, activeLayout, qtyCol, useQty, bc, saveSettings])

  const handleTestLabel = useCallback((row) => {
    const left = remainingLabels()
    if (!row || (!isSample && left < 1)) {
      setLabelsLeft(left)
      return
    }
    try {
      const { doc, labelCount } = generateLabelPdf({ rows: [row], layout: activeLayout, qtyCol: null, useQty: false, maxLabels: 1 })
      doc.save(`barcode-test-label-${Date.now()}.pdf`)
      if (!isSample) {
        recordLabels(labelCount)
        setLabelsLeft(remainingLabels())
      }
      track('label_verified')
    } catch (err) {
      track('pdf_failed')
      alert('Error generating PDF: ' + err.message)
    }
  }, [isSample, activeLayout])

  const handleDownloadXlsx = useCallback(() => {
    if (!job) return
    downloadXlsx(job.rows, `barcodes-generated-${Date.now()}.xlsx`)
    track('barcode_sheet_downloaded')
  }, [job])

  const handleStep = useCallback((n) => {
    if (n === STEP.upload) { setStep(STEP.upload); return }
    if (!job) return
    if (n === STEP.layout && chosenLayout && !chosenLayout.fits && activeLayout) setLayoutId(activeLayout.id)
    goTo(n)
  }, [job, chosenLayout, activeLayout, goTo])

  const reviewIssues = useCallback((next) => {
    if (!data || !bc) return
    const result = validateBarcodeData(data.rows.map((r) => String(r[bc.existingCol] ?? '')), bc.format)
    setGate({ kind: 'val', result, cfg: bc, fromLoad: false, next })
  }, [data, bc])

  // ------------------------------------------------------------ gates

  const gateProceedDup = ({ excluded }) => {
    const { cfg, next } = gate
    setGate(null)
    const kept = data.rows.length - excluded.length
    track('barcodes_generated', { format: cfg.format, rows: countRange(kept), duplicates_found: true })
    commit(cfg, { dup: excluded }, next)
  }
  const gateProceedVal = ({ excluded, fixes }) => {
    const { cfg, next } = gate
    setGate(null)
    track('barcode_problems_resolved', {
      rows_excluded: countRange(excluded.length),
      rows_fixed: countRange(Object.keys(fixes).length),
    })
    commit(cfg, { excluded, fixes }, next)
  }
  const gateCancel = () => {
    const { kind, cfg, fromLoad } = gate
    setGate(null)
    if (!fromLoad) return
    if (kind === 'dup') { startOver(); return }
    // Problems not fixed yet: show the Barcodes step, which offers to review them again
    commit(cfg, {}, STEP.barcodes)
  }

  // ------------------------------------------------------------ summary

  const summary = useMemo(() => {
    if (!job || !activeLayout) return []
    const madeFrom = bc.mode === 'generate'
      ? (IN_STORE_PREFIX[bc.format] ? `${barcodeTypeName(bc.format)}, in-store` : `${barcodeTypeName(bc.format)}, made from ${columnLabel(bc.sourceCol)}`)
      : isTwoD(bc.format)
        ? `${barcodeTypeName(bc.format)}${gs1.dual ? ` + ${dualName(job.rows, job.barcodeCol)}` : ''}, from your file`
        : `${barcodeTypeName(bc.format)}, from your file`
    return [
      { label: 'Fields', value: activeLayout.fields.length ? activeLayout.fields.map((f) => columnLabel(f.column)).join(', ') : 'Barcode only', step: STEP.fields },
      {
        label: 'Size',
        value: sheet
          ? `A4 sheet, ${stickersPerSheet(sheet)} per sheet (${dimensions.width} × ${dimensions.height} mm)`
          : `${dimensions.width} × ${dimensions.height} mm, ${dimensions.gap} mm gap`,
        step: STEP.size,
      },
      { label: 'Layout', value: activeLayout.name, step: STEP.layout },
      { label: 'Barcode', value: madeFrom, step: STEP.barcodes },
      { label: 'Copies', value: qtyCol && useQty ? `One per unit (${columnLabel(qtyCol)})` : 'One per product', step: STEP.fields },
    ]
  }, [job, bc, gs1, sheet, dimensions, activeLayout, qtyCol, useQty])

  // ------------------------------------------------------------ render

  const inFlow = step > STEP.upload && job && activeLayout
  const firstRow = printRows[0]

  return (
    <div className="min-h-screen bg-bg text-ink">
      {showSplash && <SplashModal onDismiss={() => setShowSplash(false)} />}

      {gate?.kind === 'dup' && (
        <DuplicateSourceGate groups={gate.groups} column={columnLabel(gate.cfg.sourceCol)} onProceed={gateProceedDup} onCancel={gateCancel} />
      )}
      {gate?.kind === 'val' && (
        <ValidationGate result={gate.result} symbology={gate.cfg.format} onProceed={gateProceedVal} onCancel={gateCancel} />
      )}

      <AppHeader
        step={inFlow ? step : STEP.upload}
        reached={reached}
        onStep={handleStep}
        onHome={startOver}
        labelsLeft={labelsLeft}
        freeLimit={FREE_LIMIT}
        dark={dark}
        onToggleTheme={() => setDark((d) => !d)}
      />

      <main>
        {!inFlow && (
          <LandingScreen onFile={handleFile} onSample={handleSample} loading={loading} error={loadError} />
        )}

        {inFlow && step === STEP.barcodes && (
          <BarcodesScreen
            config={{ ...bc, priceCol: roles.price, nameCol: roles.name, skuCol: roles.sku }}
            headers={job.headers}
            rows={job.rows}
            barcodeCol={job.barcodeCol}
            excludedCount={bc.mode === 'generate' ? dupExcluded.length : excludedRows.length}
            duplicateCount={duplicateCount}
            code39Stripped={job.code39Stripped}
            pendingIssues={pendingIssues}
            onApplyConfig={(cfg) => applyConfig(cfg, data.rows)}
            typePicker={typePicker}
            onReviewIssues={() => reviewIssues(undefined)}
            onDownloadXlsx={handleDownloadXlsx}
            onBack={() => setStep(STEP.upload)}
            onContinue={() => (pendingIssues > 0 ? reviewIssues(STEP.fields) : goTo(STEP.fields))}
          />
        )}

        {inFlow && step === STEP.fields && (
          <FieldsScreen
            columns={columns}
            barcodeCol={job.barcodeCol}
            selected={fields}
            styles={styles}
            onToggle={toggleField}
            onReorder={reorderFields}
            onStyle={(col, v) => setStyles((s) => ({ ...s, [col]: v }))}
            qtyCol={qtyCol}
            useQty={useQty}
            onUseQty={setUseQty}
            rowCount={printRows.length}
            totalLabels={totalLabels}
            layout={activeLayout}
            rows={printRows}
            onChangeSize={() => goTo(STEP.size)}
            barcode={bc}
            typePicker={typePicker}
            gs1={gs1}
            onGs1={changeGs1}
            gtinRows={job.rows}
            inStoreCount={inStoreCount}
            barcodeHeaders={data.headers}
            onChangeBarcode={(cfg) => applyConfig(cfg, data.rows, { next: cfg.mode === 'generate' ? STEP.barcodes : undefined })}
            onBack={() => goTo(STEP.barcodes)}
            onContinue={() => {
              track('columns_chosen', { format: bc.format, columns: fields.length + 1 })
              goTo(STEP.size)
            }}
          />
        )}

        {inFlow && step === STEP.size && (
          <SizeScreen
            useSheet={size.useSheet}
            onUseSheet={(useSheet) => setSize((s) => ({ ...s, useSheet }))}
            roll={size.roll}
            onRoll={(part) => setSize((s) => ({ ...s, roll: { ...s.roll, ...part } }))}
            sticker={size.sticker}
            onSticker={(label, sheetPart) => setSize((s) => ({ ...s, sticker: { label, sheet: sheetPart } }))}
            remember={size.remember}
            onRemember={(remember) => setSize((s) => ({ ...s, remember }))}
            layout={activeLayout}
            row={firstRow}
            problem={sizeProblem}
            onBack={() => goTo(STEP.fields)}
            onContinue={() => {
              if (size.remember) {
                writeJson(DIM_SAVE_KEY, {
                  labelWidth: size.roll.width, labelHeight: size.roll.height, labelGap: size.roll.gap,
                  useSheet: size.useSheet, sticker: size.sticker,
                })
              } else {
                try { localStorage.removeItem(DIM_SAVE_KEY) } catch { /* storage unavailable */ }
              }
              track('label_size_chosen', { width_mm: dimensions.width, height_mm: dimensions.height })
              handleStep(STEP.layout)
            }}
          />
        )}

        {inFlow && step === STEP.layout && (
          <LayoutScreen
            layouts={layouts}
            active={chosenLayout ?? activeLayout}
            onSelect={setLayoutId}
            row={firstRow}
            onBack={() => goTo(STEP.size)}
            onContinue={() => {
              track('layout_chosen')
              goTo(STEP.download)
            }}
          />
        )}

        {inFlow && step === STEP.download && (
          <DownloadScreen
            layout={activeLayout}
            totalLabels={totalLabels}
            rowCount={printRows.length}
            rowForLabel={rowForLabel}
            summary={summary}
            onEdit={handleStep}
            sheet={sheet}
            sheetCount={sheetCount}
            labelsAllowed={labelsAllowed}
            downloadCount={downloadCount}
            generating={generating}
            saved={saved}
            onTestLabel={handleTestLabel}
            onDownload={handleDownload}
            onNewBatch={startOver}
            onBack={() => goTo(STEP.layout)}
          />
        )}
      </main>
    </div>
  )
}
