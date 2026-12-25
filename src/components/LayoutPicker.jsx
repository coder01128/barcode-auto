import { useMemo, useState } from 'react'
import { generateLayouts } from '../utils/layoutEngine'
import LabelSvg from './LabelSvg'

const LAYOUT_SAVE_KEY = 'barcodeAuto_layout'

function loadSavedLayoutId() {
  try {
    return JSON.parse(localStorage.getItem(LAYOUT_SAVE_KEY))?.selectedLayoutId ?? null
  } catch {
    return null
  }
}

function joinNames(names) {
  const quoted = names.map((n) => `"${n}"`)
  return quoted.length < 2 ? quoted.join('') : `${quoted.slice(0, -1).join(', ')} and ${quoted.at(-1)}`
}

export default function LayoutPicker({ fields, barcodeCol, barcodeType, columnStyles, dimensions, rows, onConfirm, onBack }) {
  const [selectedId, setSelectedId] = useState(loadSavedLayoutId)
  const layouts = useMemo(
    () => generateLayouts({ fields, barcodeCol, barcodeType, columnStyles, dimensions, rows }),
    [fields, barcodeCol, barcodeType, columnStyles, dimensions, rows],
  )
  const selected = layouts.find((l) => l.id === selectedId) ?? null
  const badBarcode = layouts[0].badBarcode
  const canContinue = Boolean(selected?.fits) && badBarcode === null

  function saveDefaults() {
    if (selected) {
      localStorage.setItem(LAYOUT_SAVE_KEY, JSON.stringify({
        selectedLayoutId: selected.id,
      }))
    }
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold dark:text-[#E8E8E8]">Choose a layout</h2>
      <p className="text-sm text-neutral-600 dark:text-neutral-300">Select how your labels should look</p>

      {badBarcode !== null && (
        <div role="alert" className="rounded-lg border-2 border-[var(--color-danger-text)] p-3 text-sm text-[var(--color-danger-text)]">
          <p className="font-bold">
            {badBarcode ? `"${badBarcode}" cannot be made into this type of barcode` : 'A row has no barcode number'}
          </p>
          <p>Go back to Columns and choose another barcode format, or correct the number in your spreadsheet.</p>
        </div>
      )}

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        {layouts.map((layout) => (
          <div
            key={layout.id}
            onClick={() => setSelectedId(layout.id)}
            className={`border-2 rounded-lg p-4 cursor-pointer transition-all active:scale-[0.98] ${
              selected?.id === layout.id ? 'border-accent bg-orange-50 dark:bg-orange-900/20 shadow-md' : 'border-neutral-200 dark:border-neutral-600 hover:border-neutral-400 dark:hover:border-neutral-500 shadow-sm'
            }`}
          >
            <h3 className="font-semibold mb-1 dark:text-[#E8E8E8]">{layout.name}</h3>
            <p className="text-xs text-neutral-500 dark:text-neutral-400 mb-3">{layout.description}</p>

            {layout.fits ? (
              rows.length > 0 && (
                <LabelSvg
                  layout={layout}
                  row={rows[0]}
                  className="w-full border rounded bg-white"
                  style={{ maxHeight: '180px', aspectRatio: `${dimensions.width}/${dimensions.height}` }}
                />
              )
            ) : (
              <div role="alert" className="rounded border border-[var(--color-danger-text)] p-3 text-sm text-[var(--color-danger-text)]">
                <p className="font-bold">
                  Does not fit on a {dimensions.width} × {dimensions.height}mm label
                </p>
                <p>
                  {layout.removeFields
                    ? `Go back to Columns and remove ${joinNames(layout.removeFields)}, or use a larger label.`
                    : 'This label is too small for a barcode that scans. Use a larger label.'}
                </p>
              </div>
            )}
          </div>
        ))}
      </div>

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
            onClick={() => canContinue && onConfirm(selected)}
            disabled={!canContinue}
            className={`px-6 py-2 rounded-lg font-medium transition-all duration-200 ${
              !canContinue ? 'bg-neutral-300 dark:bg-neutral-600 text-neutral-500 dark:text-neutral-400 cursor-not-allowed' : 'bg-accent text-white hover:bg-[#d96c1e] hover:shadow-md active:scale-[0.97]'
            }`}
          >
            Next: Generate PDF
          </button>
        </div>
      </div>
    </div>
  )
}
