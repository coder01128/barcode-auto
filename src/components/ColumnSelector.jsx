import { useState, useEffect } from 'react'
import { BARCODE_TYPES, barcodeTypeLabel } from '../utils/barcodeUtils'
import { detectBarcodeColumn } from '../utils/detectBarcodeColumn'

const QTY_NAMES = ['qty', 'quantity']

/* generated: { barcodeCol, barcodeType } when the app made the barcodes itself.
   The column and format are already known then, so neither question is shown. */
export default function ColumnSelector({ headers, rows, generated, onConfirm, onBack }) {
  const [selected, setSelected] = useState({})
  const [barcodeCol, setBarcodeCol] = useState('')
  const [barcodeType, setBarcodeType] = useState('ean13')
  const [columnStyles, setColumnStyles] = useState({})
  const [useQty, setUseQty] = useState(true)
  const [loadedDefaults, setLoadedDefaults] = useState(false)
  const [pickingBarcodeCol, setPickingBarcodeCol] = useState(false)

  const COL_SAVE_KEY = 'barcodeAuto_columns'

  const qtyCol = headers.find((h) => QTY_NAMES.includes(h.toLowerCase()))

  const isImageCol = (h) => /image/i.test(h)

  useEffect(() => {
    if (headers.length > 0) {
      const init = {}
      headers.forEach((h) => { init[h] = false })

      let savedBarcodeCol = null
      const saved = localStorage.getItem(COL_SAVE_KEY)
      if (saved) {
        try {
          const parsed = JSON.parse(saved)
          if (parsed.selectedColumns) {
            parsed.selectedColumns.forEach((h) => {
              if (headers.includes(h)) init[h] = true
            })
          }
          if (headers.includes(parsed.barcodeCol)) savedBarcodeCol = parsed.barcodeCol
          if (parsed.barcodeType && !generated) setBarcodeType(parsed.barcodeType)
          if (typeof parsed.useQty === 'boolean') setUseQty(parsed.useQty)
          setLoadedDefaults(true)
        } catch { /* unreadable saved settings are ignored */ }
      }

      const col = generated?.barcodeCol ?? savedBarcodeCol ?? detectBarcodeColumn(headers, rows) ?? ''
      setBarcodeCol(col)
      setPickingBarcodeCol(col === '')
      if (generated) setBarcodeType(generated.barcodeType)

      setSelected(init)
    }
  }, [headers, rows, generated])

  function saveDefaults() {
    const cols = headers.filter((h) => selected[h] && h !== barcodeCol)
    localStorage.setItem(COL_SAVE_KEY, JSON.stringify({
      selectedColumns: cols,
      barcodeCol,
      barcodeType,
      useQty,
    }))
  }

  function toggleColumn(h) {
    setSelected((prev) => ({ ...prev, [h]: !prev[h] }))
  }

  function toggleStyle(col, style) {
    setColumnStyles((prev) => {
      const current = prev[col] || {}
      return { ...prev, [col]: { ...current, [style]: !current[style] } }
    })
  }

  const visibleHeaders = headers.filter((h) => !isImageCol(h))

  // The barcode always prints, so it is not offered as an item detail
  const detailHeaders = visibleHeaders.filter((h) => h !== barcodeCol)
  const detailCount = detailHeaders.filter((h) => selected[h]).length
  const canContinue = detailCount > 0 && barcodeCol !== ''

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold dark:text-[#E8E8E8]">Which item details should appear on your label?</h2>

      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
        <h3 className="font-semibold mb-3 dark:text-[#E8E8E8]">Item details</h3>
        {loadedDefaults && (
          <p className="text-xs text-accent mb-3 font-medium">Your last settings have been loaded. Click any column to change.</p>
        )}
        <div className="flex flex-wrap gap-2">
          {detailHeaders.map((h) => (
            <button
              key={h}
              onClick={() => toggleColumn(h)}
              className={`px-4 py-2 rounded-full text-sm font-medium border transition-all duration-200 active:scale-[0.97] ${
                selected[h] ? 'bg-accent text-white border-accent' : 'bg-white dark:bg-neutral-700 text-neutral-700 dark:text-neutral-200 border-neutral-300 dark:border-neutral-600 hover:border-neutral-400 dark:hover:border-neutral-500'
              }`}
            >
              {h}
            </button>
          ))}
        </div>
      </div>

      {!generated && (
        <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
          {pickingBarcodeCol ? (
            <>
              <label htmlFor="barcode-col" className="block font-semibold mb-3 dark:text-[#E8E8E8]">Which column has the barcode number?</label>
              <select
                id="barcode-col"
                value={barcodeCol}
                onChange={(e) => setBarcodeCol(e.target.value)}
                className="w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
              >
                <option value="" disabled>Choose a column</option>
                {[...visibleHeaders].sort((a, b) => a.localeCompare(b)).map((h) => (
                  <option key={h} value={h}>{h}</option>
                ))}
              </select>
            </>
          ) : (
            <div className="flex flex-wrap items-center justify-between gap-3 text-sm dark:text-neutral-200">
              <span>Barcode numbers: <strong>{barcodeCol}</strong> column</span>
              <button
                onClick={() => setPickingBarcodeCol(true)}
                className="px-3 py-1 rounded-lg border-2 border-[#FFD700] text-[13px] font-semibold text-[#7A6200] dark:text-[#FFD700] hover:bg-[#FFD700] hover:text-[#2D2D2D] dark:hover:text-[#2D2D2D] transition-all duration-200 active:scale-[0.97]"
              >
                Change
              </button>
            </div>
          )}
        </div>
      )}

      {!generated && (
        <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
          <h3 className="font-semibold mb-3 dark:text-[#E8E8E8]">Barcode format</h3>
          <select
            value={barcodeType}
            onChange={(e) => setBarcodeType(e.target.value)}
            className="w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
          >
            {BARCODE_TYPES.map((bt) => (
              <option key={bt.id} value={bt.id}>{barcodeTypeLabel(bt)}</option>
            ))}
          </select>
        </div>
      )}

      {qtyCol && (
        <div className="bg-orange-50 dark:bg-orange-900/10 rounded-lg border border-l-4 border-l-accent p-4">
          <h3 className="font-bold text-base mb-2 dark:text-[#E8E8E8]">Print multiple copies?</h3>
          <p className="text-sm text-neutral-600 dark:text-neutral-300 mb-3">
            Your spreadsheet has a "{qtyCol}" column. If an item says {qtyCol} 3,
            we'll print 3 labels for it instead of 1.
          </p>
          <label className="flex items-center gap-2 text-sm">
            <input
              type="checkbox"
              checked={useQty}
              onChange={(e) => setUseQty(e.target.checked)}
              className="rounded"
            />
            Yes, print the right number of labels for each item
          </label>
        </div>
      )}

      {detailCount > 0 && (
        <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
          <h3 className="font-semibold mb-3 dark:text-[#E8E8E8]">Text style (optional)</h3>
          <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-2">Make a column bold or large (e.g. price)</p>
          <div className="space-y-2">
            {detailHeaders.filter((h) => selected[h]).map((h) => (
              <div key={h} className="flex items-center justify-between text-sm">
                <span>{h}</span>
                <div className="flex gap-2">
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={columnStyles[h]?.isBold || false} onChange={() => toggleStyle(h, 'isBold')} />
                    Bold
                  </label>
                  <label className="flex items-center gap-1 text-xs">
                    <input type="checkbox" checked={columnStyles[h]?.isLarge || false} onChange={() => toggleStyle(h, 'isLarge')} />
                    Large
                  </label>
                </div>
              </div>
            ))}
          </div>
        </div>
      )}

      <div className="flex items-center gap-3">
        <button onClick={saveDefaults} className="px-4 py-1.5 text-sm font-medium rounded-full border border-accent bg-white dark:bg-[#1C1C1C] text-[var(--color-accent-text)] flex items-center gap-1.5 hover:bg-accent/10 dark:hover:bg-accent/20 transition-all duration-200 active:scale-[0.97]">
          <svg fill="none" viewBox="0 0 24 24" strokeWidth={2} stroke="currentColor" className="w-3.5 h-3.5">
            <path strokeLinecap="round" strokeLinejoin="round" d="M4.5 12.75l6 6 9-13.5" />
          </svg>
          Save for next time
        </button>
        <div className="flex gap-3 ml-auto">
          <button onClick={onBack} className="px-6 py-2 border border-neutral-300 dark:border-neutral-600 rounded-lg font-medium hover:bg-neutral-50 dark:hover:bg-neutral-700 dark:text-neutral-200 transition-all duration-200 active:scale-[0.97]">
            Back
          </button>
          <button
            onClick={() => onConfirm({ selectedCols: headers.filter((h) => h === barcodeCol || selected[h]), barcodeCol, barcodeType, columnStyles, qtyCol: useQty ? qtyCol : null, useQty })}
            disabled={!canContinue}
            className={`px-6 py-2 rounded-lg font-medium transition-colors ${
              !canContinue ? 'bg-neutral-300 dark:bg-neutral-600 text-neutral-500 dark:text-neutral-400 cursor-not-allowed' : 'bg-accent text-white hover:bg-[#d96c1e] hover:shadow-md active:scale-[0.97]'
            }`}
          >
            Next: Set label size ({detailCount} {detailCount === 1 ? 'detail' : 'details'})
          </button>
        </div>
      </div>
    </div>
  )
}
