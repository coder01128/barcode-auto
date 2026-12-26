import { useMemo, useRef, useState } from 'react'
import { Icon } from '../components/icons'
import { LabelImage } from '../components/LabelStage'
import TrackingNotice from '../components/TrackingNotice'
import { generateLayouts } from '../utils/layoutEngine'
import { generateAllBarcodes } from '../utils/barcodeGenerator'
import { formatPrice } from '../utils/fieldRoles'

// The example on the right is drawn by the real label engine from these rows
const DEMO = [
  { SKU: 'CRW-TS-001', PRODUCT: 'Classic Crew T-Shirt', PRICE: '149.99' },
  { SKU: 'SLM-JN-003', PRODUCT: 'Slim Fit Denim Jean', PRICE: '449.99' },
  { SKU: 'CNV-SN-005', PRODUCT: 'Canvas Sneaker Low', PRICE: '299.99' },
]

function DemoCard() {
  const { rows, layout } = useMemo(() => {
    const withCodes = generateAllBarcodes(DEMO, 'SKU', 'ean13').map((r) => ({ ...r, PRICE: formatPrice(r.PRICE) }))
    const layouts = generateLayouts({
      fields: ['PRODUCT', 'PRICE', 'SKU', 'GENERATED_BARCODE'],
      barcodeCol: 'GENERATED_BARCODE',
      barcodeType: 'ean13',
      columnStyles: { PRODUCT: { isBold: true }, PRICE: { isBold: true, isLarge: true } },
      dimensions: { width: 40, height: 30 },
      rows: withCodes,
      roles: { name: 'PRODUCT', price: 'PRICE', sku: 'SKU' },
    })
    return { rows: withCodes, layout: layouts[0] }
  }, [])

  return (
    <div className="rounded-[28px] border border-line bg-surface p-6 xl:p-8 shadow-card" aria-hidden="true">
      <div className="rounded-2xl border border-line bg-bg overflow-hidden">
        <div className="flex items-center justify-between px-5 py-3.5 border-b border-line">
          <span className="flex items-center gap-2 font-semibold text-ink text-[15px]">
            <Icon name="file" className="w-4 h-4 text-ok" /> stock-list.xlsx
          </span>
          <span className="text-[13px] text-ink-3">10 rows</span>
        </div>
        <table className="w-full text-sm">
          <thead>
            <tr className="text-left text-[13px] uppercase tracking-wider text-ink-3">
              <th className="font-medium px-5 py-2.5">SKU</th>
              <th className="font-medium px-2 py-2.5">Product</th>
              <th className="font-medium px-5 py-2.5 text-right">Price</th>
            </tr>
          </thead>
          <tbody>
            {DEMO.map((r) => (
              <tr key={r.SKU} className="border-t border-line text-ink">
                <td className="px-5 py-3 font-mono text-[13px]">{r.SKU}</td>
                <td className="px-2 py-3">{r.PRODUCT}</td>
                <td className="px-5 py-3 text-right tabular">{r.PRICE}</td>
              </tr>
            ))}
          </tbody>
        </table>
      </div>
      <div className="flex items-center justify-center gap-3 my-5 text-sm text-ink-2">
        <span className="flex h-9 w-9 items-center justify-center rounded-full bg-accent text-on-accent">
          <Icon name="download" className="w-4 h-4" strokeWidth={2.25} />
        </span>
        Print-ready PDF
      </div>
      <div className="grid grid-cols-2 gap-4 items-start">
        <LabelImage layout={layout} row={rows[0]} maxWidth={260} maxHeight={200} className="w-full" />
        <LabelImage layout={layout} row={rows[1]} maxWidth={260} maxHeight={200} className="w-full" />
      </div>
    </div>
  )
}

export default function LandingScreen({ onFile, onSample, loading, error }) {
  const [dragOver, setDragOver] = useState(false)
  const input = useRef(null)
  const open = () => input.current?.click()

  return (
    <div className="flex min-h-[calc(100vh-4rem)] flex-col">
      <div className="mx-auto w-full max-w-6xl flex-1 px-4 sm:px-6 lg:px-8 py-8 sm:py-14 lg:py-20">
        <div className="grid items-center gap-12 lg:grid-cols-[1.15fr_1fr] xl:gap-20">
          <div>
            <p className="inline-flex items-center gap-2 rounded-full border border-line px-3.5 py-1.5 text-[13px] sm:text-sm text-ink-2">
              <Icon name="shield" className="w-4 h-4 text-accent-ink" />
              <span className="sm:hidden">No signup. Your file stays on your device.</span>
              <span className="hidden sm:inline">No signup. No install. Works in your browser.</span>
            </p>
            <h1 className="mt-6 text-[44px] leading-[1.02] sm:text-6xl lg:text-[72px] font-extrabold tracking-[-0.035em] text-ink">
              Spreadsheet to labels. <span className="text-accent-ink">Instantly.</span>
            </h1>
            <p className="mt-5 max-w-xl text-lg sm:text-xl leading-relaxed text-ink-2">
              Upload your stock spreadsheet, pick your columns, download print-ready labels in under 60 seconds.
            </p>

            <div
              role="button"
              tabIndex={0}
              aria-label="Choose your spreadsheet. Excel or CSV."
              onClick={open}
              onKeyDown={(e) => { if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); open() } }}
              onDragOver={(e) => { e.preventDefault(); setDragOver(true) }}
              onDragLeave={() => setDragOver(false)}
              onDrop={(e) => { e.preventDefault(); setDragOver(false); onFile(e.dataTransfer.files[0]) }}
              className={`group mt-8 sm:mt-10 flex flex-col items-center justify-center rounded-3xl border-2 border-dashed px-6 py-10 sm:py-14 text-center transition-colors duration-150 ${
                dragOver ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface hover:border-accent hover:bg-surface-2'
              }`}
            >
              <input
                ref={input}
                type="file"
                accept=".xlsx,.xls,.csv"
                className="hidden"
                onChange={(e) => { onFile(e.target.files[0]); e.target.value = '' }}
              />
              <span className="flex h-14 w-14 sm:h-16 sm:w-16 items-center justify-center rounded-2xl bg-accent-soft text-accent-ink border border-accent-line/40 group-hover:scale-105 transition-transform">
                <Icon name="upload" className="w-7 h-7" strokeWidth={2} />
              </span>
              <p className="mt-5 text-lg sm:text-xl font-bold text-ink">
                {loading === 'file' ? 'Reading your file…' : (
                  <><span className="sm:hidden">Choose your spreadsheet</span><span className="hidden sm:inline">Drop your spreadsheet here</span></>
                )}
              </p>
              <p className="mt-2 text-[15px] text-ink-2">
                <span className="hidden sm:inline">or <span className="font-semibold text-accent-ink underline underline-offset-4 decoration-2">browse files</span> · </span>
                .xlsx, .xls or .csv
              </p>
            </div>

            {error && (
              <p role="alert" className="mt-4 flex gap-2.5 rounded-xl border border-danger px-4 py-3 text-[15px] text-ink">
                <Icon name="warning" className="w-5 h-5 text-danger mt-0.5" />
                {error}
              </p>
            )}

            <p className="mt-5 flex items-start gap-3 rounded-xl border border-accent-line bg-accent-soft px-4 py-3.5 text-[16px] font-medium text-ink">
              <Icon name="info" className="w-5 h-5 mt-0.5 text-accent-ink" strokeWidth={2} />
              <span>
                <span className="font-bold">Barcodes already in your file?</span> We spot them and skip straight to labels.
              </span>
            </p>

            <p className="mt-8 text-[15px] text-ink-2">No file handy? Try a sample:</p>
            <div className="mt-3 flex flex-col sm:flex-row sm:flex-wrap gap-3">
              {[
                { key: 'need', label: 'Try a sample without barcodes', short: 'Products without barcodes' },
                { key: 'have', label: 'Try one with barcodes', short: 'Products with barcodes' },
              ].map((s) => (
                <button
                  key={s.key}
                  type="button"
                  onClick={() => onSample(s.key)}
                  disabled={Boolean(loading)}
                  className="flex items-center justify-between gap-3 whitespace-nowrap h-14 sm:h-12 rounded-xl border border-accent-ink bg-surface px-5 text-[16px] sm:text-[15px] font-medium text-ink hover:border-accent hover:bg-surface-2 transition-colors active:scale-[0.98] disabled:opacity-60"
                >
                  <span className="sm:hidden">{loading === s.key ? 'Loading…' : s.short}</span>
                  <span className="hidden sm:inline">{loading === s.key ? 'Loading…' : s.label}</span>
                  <Icon name="chevronRight" className="w-4 h-4 text-ink-3 sm:hidden" />
                </button>
              ))}
            </div>
          </div>

          <div className="hidden lg:block">
            <DemoCard />
          </div>
        </div>
      </div>

      <footer className="border-t border-line px-4 py-6">
        <TrackingNotice />
      </footer>
    </div>
  )
}
