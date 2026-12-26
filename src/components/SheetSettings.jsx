import { A4, SHEET_PRESETS, centredMargins, sheetProblem, stickerPosition, stickersPerSheet } from '../utils/labelSheet'

const CARD = 'bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4'
const INPUT = 'w-full p-2 border rounded-lg text-sm dark:bg-neutral-700 dark:border-neutral-600 dark:text-neutral-200'
const MAX_DRAWN = 500

function NumberField({ label, value, onChange, step = 0.1, min = 0 }) {
  return (
    <label className="block text-sm font-medium dark:text-neutral-200">
      <span className="block mb-1">{label}</span>
      <input type="number" min={min} step={step} value={value} onChange={(e) => onChange(Number(e.target.value))} className={INPUT} />
    </label>
  )
}

/** Settings for A4 sticker sheets. `label` is one sticker, `sheet` is the grid. */
export default function SheetSettings({ label, sheet, onChange }) {
  const setLabel = (part) => onChange({ ...label, ...part }, sheet)
  const setSheet = (part) => onChange(label, { ...sheet, ...part })
  const problem = sheetProblem(label, sheet)
  const total = stickersPerSheet(sheet)
  const canDraw = total >= 1 && total <= MAX_DRAWN && Number.isInteger(sheet.columns) && label.width > 0 && label.height > 0

  return (
    <>
      <div className={CARD}>
        <h3 className="font-semibold mb-3 text-sm text-neutral-600 dark:text-neutral-400">Common A4 sheets</h3>
        <div className="flex flex-wrap gap-2">
          {SHEET_PRESETS.map((p) => {
            const selected = p.label.width === label.width && p.label.height === label.height
              && Object.keys(p.sheet).every((k) => p.sheet[k] === sheet[k])
            return (
              <button
                key={`${p.label.width}x${p.label.height}`}
                onClick={() => onChange(p.label, { ...p.sheet, startAt: 1 })}
                aria-pressed={selected}
                className={`px-3 py-1.5 text-sm border-2 border-[#FFD700] rounded-lg font-medium transition-all duration-200 active:scale-[0.95] ${
                  selected ? 'bg-[#FFD700] text-[#2D2D2D]' : 'hover:bg-[#FFD700]/20 dark:text-neutral-200'
                }`}
              >
                {stickersPerSheet(p.sheet)} per sheet ({p.label.width} × {p.label.height}mm)
              </button>
            )
          })}
        </div>
        <p className="mt-3 text-[13px] text-neutral-600 dark:text-neutral-300">
          Check these against the measurements on your pack. Brands can differ slightly.
        </p>
      </div>

      <div className={CARD}>
        <h3 className="font-semibold mb-4 dark:text-[#E8E8E8]">Sheet measurements (mm)</h3>
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-4">
          <NumberField label="Sticker width" value={label.width} onChange={(width) => setLabel({ width })} />
          <NumberField label="Sticker height" value={label.height} onChange={(height) => setLabel({ height })} />
          <NumberField label="Stickers across" step={1} min={1} value={sheet.columns} onChange={(columns) => setSheet({ columns })} />
          <NumberField label="Stickers down" step={1} min={1} value={sheet.rows} onChange={(rows) => setSheet({ rows })} />
          <NumberField label="Gap across" value={sheet.gapX} onChange={(gapX) => setSheet({ gapX })} />
          <NumberField label="Gap down" value={sheet.gapY} onChange={(gapY) => setSheet({ gapY })} />
          <NumberField label="Left margin" value={sheet.marginLeft} onChange={(marginLeft) => setSheet({ marginLeft })} />
          <NumberField label="Top margin" value={sheet.marginTop} onChange={(marginTop) => setSheet({ marginTop })} />
        </div>
        <button
          onClick={() => setSheet(centredMargins(label, sheet))}
          className="mt-4 px-3 py-1.5 text-sm font-semibold rounded-lg border-2 border-[#FFD700] hover:bg-[#FFD700]/20 dark:text-neutral-200 transition-all duration-200 active:scale-[0.97]"
        >
          Centre stickers on the page
        </button>
      </div>

      {problem && (
        <p role="alert" className="rounded-lg border-2 border-[var(--color-danger-text)] p-3 text-sm font-bold text-[var(--color-danger-text)]">
          {problem}
        </p>
      )}

      <div className={CARD}>
        <h3 className="font-semibold mb-1 dark:text-[#E8E8E8]">Using a part-used sheet?</h3>
        <p className="mb-3 text-sm text-neutral-600 dark:text-neutral-300">
          Click the first unused sticker, or type its number. Count left to right, then down.
        </p>
        <div className="max-w-[180px] mb-4">
          <NumberField label="Start at sticker" step={1} min={1} value={sheet.startAt} onChange={(startAt) => setSheet({ startAt })} />
        </div>
        {canDraw && (
          <svg viewBox={`0 0 ${A4.width} ${A4.height}`} className="block mx-auto w-full max-w-[320px] bg-white border" role="img" aria-label={`A4 sheet with ${total} stickers, starting at sticker ${sheet.startAt}`}>
            {Array.from({ length: total }, (_, slot) => {
              const { x, y } = stickerPosition(label, sheet, slot)
              const used = slot + 1 < sheet.startAt
              return (
                <g key={slot} onClick={() => setSheet({ startAt: slot + 1 })} className="cursor-pointer">
                  <rect
                    x={x} y={y} width={label.width} height={label.height} rx={1.5}
                    fill={used ? '#D4D4D4' : '#FFF3B0'} stroke="#2D2D2D" strokeWidth={0.4}
                  />
                  <text
                    x={x + label.width / 2} y={y + label.height / 2} textAnchor="middle" dominantBaseline="central"
                    fontSize={Math.min(10, label.height * 0.5, label.width * 0.3)} fill="#2D2D2D"
                  >
                    {slot + 1}
                  </text>
                </g>
              )
            })}
          </svg>
        )}
        <p className="mt-3 text-[13px] text-center text-neutral-600 dark:text-neutral-300">Yellow stickers will be used. Grey ones are skipped.</p>
      </div>
    </>
  )
}
