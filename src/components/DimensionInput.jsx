import { useState } from 'react'
import { SHEET_PRESETS, sheetProblem } from '../utils/labelSheet'
import SheetSettings from './SheetSettings'

const DIM_SAVE_KEY = 'barcodeAuto_dimensions'

const PRESETS = [
  { label: '40×30mm', w: 40, h: 30, gap: 3 },
  { label: '50×25mm', w: 50, h: 25, gap: 3 },
  { label: '50×30mm', w: 50, h: 30, gap: 3 },
  { label: '60×40mm', w: 60, h: 40, gap: 5 },
  { label: '100×150mm (4×6in)', w: 100, h: 150, gap: 5 },
  { label: 'Shipping 100×70mm', w: 100, h: 70, gap: 5 },
]

const DEFAULT_SHEET = SHEET_PRESETS.find((p) => p.label.width === 63.5 && p.sheet.rows === 7)

function loadDefaults() {
  try {
    return JSON.parse(localStorage.getItem(DIM_SAVE_KEY)) ?? {}
  } catch {
    return {}
  }
}

/** `initial` is the size already chosen for this job, so going back keeps a sheet setup. */
export default function DimensionInput({ initial, onConfirm, onBack }) {
  const [saved] = useState(loadDefaults)
  const [width, setWidth] = useState(saved.labelWidth || 40)
  const [height, setHeight] = useState(saved.labelHeight || 30)
  const [gap, setGap] = useState(typeof saved.labelGap === 'number' ? saved.labelGap : 3)

  const [useSheet, setUseSheet] = useState(initial ? Boolean(initial.sheet) : Boolean(saved.useSheet))
  const [sticker, setSticker] = useState(() => {
    if (initial?.sheet) return { label: { width: initial.width, height: initial.height }, sheet: initial.sheet }
    const { label, sheet } = saved.sticker?.label && saved.sticker?.sheet ? saved.sticker : DEFAULT_SHEET
    return { label, sheet: { ...sheet, startAt: 1 } }
  })
  const canContinue = !useSheet || !sheetProblem(sticker.label, sticker.sheet)

  function handlePreset(p) {
    setWidth(p.w)
    setHeight(p.h)
    setGap(p.gap)
  }

  function saveDefaults() {
    localStorage.setItem(DIM_SAVE_KEY, JSON.stringify({
      labelWidth: width,
      labelHeight: height,
      labelGap: gap,
      useSheet,
      sticker,
    }))
  }

  function confirm() {
    onConfirm(useSheet ? { ...sticker.label, sheet: sticker.sheet } : { width, height, gap })
  }

  return (
    <div className="space-y-6">
      <h2 className="text-xl font-bold">Label dimensions</h2>

      <div>
        <h3 id="print-on" className="font-semibold mb-2 dark:text-[#E8E8E8]">What are you printing on?</h3>
        <div role="group" aria-labelledby="print-on" className="grid grid-cols-1 sm:grid-cols-2 gap-3">
          {[
            { sheet: false, name: 'Label roll', detail: 'Label printer, one label at a time' },
            { sheet: true, name: 'A4 sticker sheet', detail: 'Ordinary printer, many stickers per page' },
          ].map((o) => (
            <button
              key={o.name}
              onClick={() => setUseSheet(o.sheet)}
              aria-pressed={useSheet === o.sheet}
              className={`p-3 text-left rounded-lg border-2 border-[#FFD700] transition-all duration-200 active:scale-[0.98] ${
                useSheet === o.sheet ? 'bg-[#FFD700] text-[#2D2D2D]' : 'hover:bg-[#FFD700]/20 dark:text-neutral-200'
              }`}
            >
              <span className="block font-bold">{o.name}</span>
              <span className="block text-sm">{o.detail}</span>
            </button>
          ))}
        </div>
      </div>

      {useSheet ? (
        <SheetSettings label={sticker.label} sheet={sticker.sheet} onChange={(label, sheet) => setSticker({ label, sheet })} />
      ) : (
      <>

      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
        <h3 className="font-semibold mb-3 text-sm text-neutral-600 dark:text-neutral-400">Common sizes</h3>
        <div className="flex flex-wrap gap-2">
          {PRESETS.map((p) => {
            const sel = p.w === width && p.h === height && p.gap === gap
            return (
              <button
                key={p.label}
                onClick={() => handlePreset(p)}
                className={`px-3 py-1.5 text-sm border rounded-lg transition-all duration-200 active:scale-[0.95] ${
                  sel
                    ? 'bg-accent text-white border-accent shadow-sm'
                    : 'border-accent/40 hover:bg-neutral-50 dark:hover:bg-neutral-700 dark:text-neutral-200'
                }`}
              >
                {p.label}
              </button>
            )
          })}
        </div>
      </div>

      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
        <h3 className="font-semibold mb-4 dark:text-[#E8E8E8]">Enter your own label size if you don't see it above (mm)</h3>
        <div className="grid grid-cols-3 gap-4">
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-neutral-200">Width (mm)</label>
            <p className="text-[13px] text-[#444] dark:text-neutral-400 mb-1 leading-tight">measured across the roll</p>
            <input
              type="number"
              min={10}
              max={300}
              value={width}
              onChange={(e) => setWidth(Number(e.target.value))}
              className="w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-neutral-200">Height (mm)</label>
            <p className="text-[13px] text-[#444] dark:text-neutral-400 mb-1 leading-tight">measured along feed direction</p>
            <input
              type="number"
              min={10}
              max={300}
              value={height}
              onChange={(e) => setHeight(Number(e.target.value))}
              className="w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
            />
          </div>
          <div>
            <label className="block text-sm font-medium mb-1 dark:text-neutral-200">Gap</label>
            <input
              type="number"
              min={0}
              max={20}
              value={gap}
              onChange={(e) => setGap(Number(e.target.value))}
              className="w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200"
            />
            <p className="text-[13px] text-[#444] dark:text-neutral-400 mt-1 leading-tight">The gap between labels on your roll — measure from the bottom of one label to the top of the next. Usually 2–3mm. See the Preview below. A wrong value drifts progressively down the roll.</p>
          </div>
        </div>
      </div>

      {/* Simplified preview — labels shown vertically like the printer output */}
      <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4">
        <h3 className="font-semibold mb-3 text-sm text-neutral-600 dark:text-neutral-400">Preview</h3>

        <div className="flex flex-col items-center gap-0">
          {/* First label */}
          <div
            className="border-2 border-primary rounded bg-primary/5 dark:bg-primary/20 flex items-center justify-center"
            style={{
              width: `${Math.max(Math.min(width * 5, 350), 150)}px`,
              height: `${Math.max(Math.min(height * 5, 250), 80)}px`
            }}
          >
            <div className="text-center">
              <div className="text-base font-bold text-primary dark:text-[#E8E8E8]">{width} × {height}mm</div>
              <div className="text-sm text-neutral-500 dark:text-neutral-400">your label</div>
            </div>
          </div>

          {/* Gap indicator */}
          {gap > 0 && (
            <div
              className="bg-neutral-100 dark:bg-neutral-700 w-full flex items-center justify-center border-x-2 border-dashed border-neutral-300 dark:border-neutral-600"
              style={{
                width: `${Math.max(Math.min(width * 5, 350), 150)}px`,
                height: `${Math.max(gap * 5, 20)}px`
              }}
            >
              <span className="text-sm text-neutral-400 dark:text-neutral-500">{gap}mm gap</span>
            </div>
          )}

          <svg
            width={Math.max(Math.min(width * 5, 250), 150)}
            height={Math.max(Math.min(height * 5, 250), 50)}
            className="border-2 border-dashed border-neutral-400 dark:border-neutral-600 rounded"
          >
            <rect width="100%" height="100%" className="fill-neutral-100 dark:fill-neutral-600" />
            <text x="50%" y="50%" textAnchor="middle" dominantBaseline="middle" fontSize="13" className="fill-neutral-500 dark:fill-neutral-300">
              next label
            </text>
          </svg>
        </div>

        <p className="text-sm text-neutral-500 dark:text-neutral-400 mt-3 text-center font-medium">
          Total pitch: {height + gap}mm (label + gap)
        </p>
      </div>

      </>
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
            onClick={confirm}
            disabled={!canContinue}
            className={`px-6 py-2 rounded-lg font-medium transition-all duration-200 ${
              canContinue ? 'bg-accent text-white hover:bg-[#d96c1e] hover:shadow-md active:scale-[0.97]' : 'bg-neutral-300 dark:bg-neutral-600 text-neutral-500 dark:text-neutral-400 cursor-not-allowed'
            }`}
          >
            Next: Choose layout
          </button>
        </div>
      </div>
    </div>
  )
}
