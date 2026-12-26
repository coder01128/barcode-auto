import { useEffect, useRef, useState } from 'react'
import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { LabelImage, LiveDot, Pager, Stage, StageProblem } from '../components/LabelStage'
import BarcodeChangeModal from '../components/BarcodeChangeModal'
import { Button, Card, Segmented, TextButton, Toggle } from '../components/ui'
import BarcodeTypePicker from '../components/BarcodeTypePicker'
import Gs1Panel from '../components/Gs1Panel'
import { isTwoD } from '../utils/barcodeUtils'
import { columnLabel } from '../utils/fieldRoles'
import { fitMessage } from '../utils/fitMessage'

const EMPHASIS = [
  { value: 'normal', label: 'Normal' },
  { value: 'bold', label: 'Bold' },
  { value: 'large', label: 'Large' },
]

function Chip({ on, children, onClick }) {
  return (
    <button
      type="button"
      onClick={onClick}
      aria-pressed={on}
      className={`inline-flex items-center gap-2 h-11 sm:h-12 rounded-full border-2 px-4 sm:px-5 text-[15px] sm:text-base font-semibold transition-colors duration-150 active:scale-[0.97] ${
        on
          ? 'border-accent bg-accent-soft text-accent-ink hover:bg-surface-2'
          : 'border-line-strong text-ink hover:border-accent hover:bg-surface-2'
      }`}
    >
      <Icon name={on ? 'check' : 'plus'} className="w-4 h-4" strokeWidth={2.5} />
      {children}
    </button>
  )
}

/**
 * The fields on the label, top to bottom. Drag a row by its handle (mouse or
 * touch) or focus the handle and use the up and down arrow keys to move it.
 */
function FieldOrderList({ order, hidden, styles, onStyle, onReorder, barcodeCol }) {
  const rowsRef = useRef({})
  const [dragging, setDragging] = useState(null)
  const [announce, setAnnounce] = useState('')

  const moveTo = (col, index) => {
    const rest = order.filter((c) => c !== col)
    const at = Math.max(0, Math.min(rest.length, index))
    const next = [...rest.slice(0, at), col, ...rest.slice(at)]
    if (next.some((c, i) => c !== order[i])) {
      onReorder(next)
      setAnnounce(`${columnLabel(col)}, position ${at + 1} of ${order.length}`)
    }
  }

  const onPointerDown = (e, col) => {
    if (e.button !== undefined && e.button !== 0) return
    e.preventDefault()
    setDragging(col)
  }

  // While dragging, follow the pointer on the whole window. Moving a row down
  // moves its element in the page, and the browser drops any pointer capture
  // on a moved element, so listening on the handle alone stops after one step.
  const latest = useRef(null)
  useEffect(() => { latest.current = { order, moveTo } })
  useEffect(() => {
    if (!dragging) return undefined
    const onMove = (e) => {
      const { order: current, moveTo: move } = latest.current
      // New spot: after every other row whose middle is above the pointer
      const index = current
        .filter((c) => c !== dragging)
        .filter((c) => {
          const r = rowsRef.current[c]?.getBoundingClientRect()
          return r && r.top + r.height / 2 < e.clientY
        }).length
      move(dragging, index)
    }
    const onEnd = () => setDragging(null)
    window.addEventListener('pointermove', onMove)
    window.addEventListener('pointerup', onEnd)
    window.addEventListener('pointercancel', onEnd)
    return () => {
      window.removeEventListener('pointermove', onMove)
      window.removeEventListener('pointerup', onEnd)
      window.removeEventListener('pointercancel', onEnd)
    }
  }, [dragging])

  const onKeyDown = (e, col) => {
    const i = order.indexOf(col)
    if (e.key === 'ArrowUp' && i > 0) { e.preventDefault(); moveTo(col, i - 1) }
    if (e.key === 'ArrowDown' && i < order.length - 1) { e.preventDefault(); moveTo(col, i + 1) }
  }

  return (
    <>
      <ul className="divide-y divide-line">
        {order.map((c) => (
          <li
            key={c}
            ref={(el) => { rowsRef.current[c] = el }}
            className={`flex flex-wrap items-center gap-x-3 gap-y-2 py-3 -mx-2 px-2 rounded-lg transition-colors ${
              dragging === c ? 'bg-surface-2 ring-2 ring-accent' : ''
            }`}
          >
            <button
              type="button"
              aria-label={`Move ${columnLabel(c)}. Use the up and down arrow keys.`}
              title="Drag to reorder"
              onPointerDown={(e) => onPointerDown(e, c)}
              onKeyDown={(e) => onKeyDown(e, c)}
              className={`flex h-10 w-8 shrink-0 items-center justify-center rounded-md text-ink-2 hover:text-ink hover:bg-surface-2 touch-none ${
                dragging === c ? 'cursor-grabbing' : 'cursor-grab'
              }`}
            >
              <Icon name="grip" className="w-5 h-5" strokeWidth={3} />
            </button>
            <span className="flex-1 min-w-0">
              <span className="block text-[16px] text-ink truncate">{columnLabel(c)}</span>
              {hidden.includes(c) && <span className="block text-sm text-ink-2">Not shown in this layout</span>}
            </span>
            <div className="w-full pl-11 sm:w-auto sm:pl-0">
              <Segmented label={`${columnLabel(c)} text`} value={styles[c] ?? 'normal'} onChange={(v) => onStyle(c, v)} options={EMPHASIS} />
            </div>
          </li>
        ))}
        <li className="flex items-center gap-3 py-3 -mx-2 px-2 text-ink-2">
          <span className="flex h-10 w-8 shrink-0 items-center justify-center"><Icon name="lock" className="w-4 h-4" /></span>
          <span className="text-[16px]">{columnLabel(barcodeCol)} · always at the bottom</span>
        </li>
      </ul>
      <p className="sr-only" aria-live="polite">{announce}</p>
    </>
  )
}

export default function FieldsScreen({
  columns, barcodeCol, selected, styles, onToggle, onStyle, onReorder,
  qtyCol, useQty, onUseQty, rowCount, totalLabels,
  layout, rows, onChangeSize, onBack, onContinue,
  barcode, typePicker, barcodeHeaders, onChangeBarcode,
  gs1, onGs1, gtinRows, inStoreCount,
}) {
  const [index, setIndex] = useState(0)
  const [changing, setChanging] = useState(false)
  const fromFile = barcode?.mode === 'existing'
  const row = rows[Math.min(index, rows.length - 1)]
  const unselected = columns.filter((c) => !selected.includes(c))
  // Top to bottom as the label prints them; fields this layout leaves out go last
  const shownCols = layout.fields.map((f) => f.column).filter((c) => selected.includes(c))
  const hidden = selected.filter((c) => !shownCols.includes(c))
  const order = [...shownCols, ...hidden]
  const problem = fitMessage(layout, columnLabel)
  const { width, height } = layout.dimensions
  const labels = `${totalLabels} label${totalLabels === 1 ? '' : 's'}`

  // Files with barcodes: the type is checked here. Phones see it before the preview.
  const typeSection = fromFile && (
              <section aria-label="Barcode type" className="rounded-2xl border-2 border-accent-line bg-surface p-5">
                <h2 className="text-xl font-bold tracking-tight text-ink">Check your barcode type</h2>
                <p className="mt-1 mb-4 text-[15px] text-ink-2">
                  {barcode.guessed
                    ? <>We picked the type your numbers look like, from your &ldquo;{columnLabel(barcodeCol)}&rdquo; column. Check it matches your packaging.</>
                    : <>Printing the numbers in your &ldquo;{columnLabel(barcodeCol)}&rdquo; column.</>}
                  {' '}<TextButton onClick={() => setChanging(true)}>Change column</TextButton>
                </p>
                <BarcodeTypePicker mode="existing" columns="grid-cols-1 sm:grid-cols-2" {...typePicker} />
                {isTwoD(barcode.format) && (
                  <Gs1Panel
                    format={barcode.format}
                    gs1={gs1}
                    onGs1={onGs1}
                    headers={barcodeHeaders}
                    barcodeCol={barcodeCol}
                    rows={gtinRows}
                    inStoreCount={inStoreCount}
                    layout={layout}
                  />
                )}
              </section>
  )

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="grid gap-6 lg:gap-10 lg:grid-cols-[1fr_1fr] items-start">
          {fromFile && <div className="lg:hidden">{typeSection}</div>}
          {/* Preview first on phones, right-hand side on wide screens */}
          <div className="lg:order-2 lg:sticky lg:top-24">
            <Stage
              header={<span className="hidden lg:inline"><LiveDot />Live preview</span>}
              headerRight={<Pager index={index} count={rows.length} onChange={setIndex} />}
              bodyClass="min-h-[240px] lg:min-h-[560px]"
              footer={(
                <div className="flex flex-wrap items-center justify-center gap-x-4 gap-y-2">
                  <p className="text-[17px] text-ink">
                    <span className="text-ink-2">Label size</span>{' '}
                    <span className="font-bold tabular">{width} × {height} mm</span>
                  </p>
                  <Button variant="secondary" onClick={onChangeSize}>
                    <Icon name="ruler" className="w-4 h-4" strokeWidth={2} /> Change size
                  </Button>
                </div>
              )}
            >
              {problem ? (
                <div className="flex flex-col items-center gap-3">
                  <StageProblem>{problem}</StageProblem>
                  {layout.dualTooNarrow && (
                    <Button variant="secondary" onClick={() => onGs1({ dual: false })}>Print the 2D code only</Button>
                  )}
                </div>
              ) : row && <LabelImage layout={layout} row={row} maxWidth={440} maxHeight={380} />}
            </Stage>
          </div>

          <div className="lg:order-1 space-y-5">
            <div>
              <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight text-ink">What goes on the label?</h1>
              <p className="mt-1.5 text-[15px] sm:text-lg text-ink-2">Tap to add or remove. The preview updates as you go.</p>
            </div>

            {fromFile && <div className="hidden lg:block">{typeSection}</div>}

            <Card className="p-5">
              <h2 className="mb-4 text-[15px] font-semibold text-ink-2">Columns from your file</h2>
              <div className="flex flex-wrap gap-2.5 sm:gap-3">
                <span className="inline-flex items-center gap-2 h-11 sm:h-12 rounded-full bg-surface-2 px-4 sm:px-5 text-[15px] sm:text-base text-ink-2" title="The barcode is always printed">
                  <Icon name="lock" className="w-4 h-4" />
                  {columnLabel(barcodeCol)} · always on
                </span>
                {selected.map((c) => <Chip key={c} on onClick={() => onToggle(c)}>{columnLabel(c)}</Chip>)}
                {unselected.map((c) => <Chip key={c} on={false} onClick={() => onToggle(c)}>{columnLabel(c)}</Chip>)}
              </div>
            </Card>

            <Card className="p-5">
              <h2 className="text-[15px] font-semibold text-ink-2">On the label, top to bottom</h2>
              <p className="mt-0.5 mb-2 text-sm text-ink-2">Drag to change the order. Pick how big each one prints.</p>
              <FieldOrderList
                order={order}
                hidden={hidden}
                styles={styles}
                onStyle={onStyle}
                onReorder={onReorder}
                barcodeCol={barcodeCol}
              />
            </Card>

            {qtyCol && (
              <Card className="p-5 flex items-center justify-between gap-4">
                <div>
                  <h2 className="text-[16px] font-semibold text-ink">One label per unit in stock</h2>
                  <p id="qty-help" className="mt-0.5 text-sm text-ink-2">
                    {useQty
                      ? `Uses your ${columnLabel(qtyCol)} column: ${labels} from ${rowCount} product${rowCount === 1 ? '' : 's'}.`
                      : `Off: one label per product, ${labels}.`}
                  </p>
                </div>
                <Toggle checked={useQty} onChange={onUseQty} label="One label per unit in stock" describedBy="qty-help" />
              </Card>
            )}
          </div>
        </div>
      </div>

      <ActionBar onBack={onBack} aside={`${selected.length + 1} item${selected.length === 0 ? '' : 's'} on each label · ${labels}`}>
        <Button variant="primary" size="lg" onClick={onContinue} className="flex-1 sm:flex-none">
          Continue <Icon name="arrowRight" className="w-5 h-5" strokeWidth={2.25} />
        </Button>
      </ActionBar>

      {changing && (
        <BarcodeChangeModal
          config={barcode}
          headers={barcodeHeaders}
          onClose={() => setChanging(false)}
          onApply={(cfg) => { setChanging(false); onChangeBarcode(cfg) }}
        />
      )}
    </>
  )
}
