import { useState } from 'react'
import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { LabelImage, LiveDot, Pager, Stage, StageProblem } from '../components/LabelStage'
import BarcodeChangeModal from '../components/BarcodeChangeModal'
import { Button, Card, Segmented, TextButton, Toggle } from '../components/ui'
import { BARCODE_TYPES, barcodeTypeName } from '../utils/barcodeUtils'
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

export default function FieldsScreen({
  columns, barcodeCol, selected, styles, onToggle, onStyle,
  qtyCol, useQty, onUseQty, rowCount, totalLabels,
  layout, rows, onChangeSize, onBack, onContinue,
  barcode, barcodeHeaders, onChangeBarcode,
}) {
  const [index, setIndex] = useState(0)
  const [changing, setChanging] = useState(false)
  const fromFile = barcode?.mode === 'existing'
  const typeInfo = BARCODE_TYPES.find((t) => t.id === barcode?.format)
  const row = rows[Math.min(index, rows.length - 1)]
  const unselected = columns.filter((c) => !selected.includes(c))
  const problem = fitMessage(layout, columnLabel)
  const { width, height } = layout.dimensions
  const labels = `${totalLabels} label${totalLabels === 1 ? '' : 's'}`

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="grid gap-6 lg:gap-10 lg:grid-cols-[1fr_1fr] items-start">
          {/* Preview first on phones, right-hand side on wide screens */}
          <div className="lg:order-2 lg:sticky lg:top-24">
            <Stage
              header={<span className="hidden lg:inline"><LiveDot />Live preview</span>}
              headerRight={<Pager index={index} count={rows.length} onChange={setIndex} />}
              bodyClass="min-h-[240px] lg:min-h-[560px]"
              footer={(
                <p className="text-sm text-ink-2 text-center">
                  {width} × {height} mm label · <TextButton onClick={onChangeSize}>Change size</TextButton>
                </p>
              )}
            >
              {problem ? <StageProblem>{problem}</StageProblem> : row && <LabelImage layout={layout} row={row} maxWidth={440} maxHeight={380} />}
            </Stage>
          </div>

          <div className="lg:order-1 space-y-5">
            <div>
              <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight text-ink">What goes on the label?</h1>
              <p className="mt-1.5 text-[15px] sm:text-lg text-ink-2">Tap to add or remove. The preview updates as you go.</p>
            </div>

            {fromFile && (
              <Card className="p-5 flex flex-wrap items-center justify-between gap-4">
                <div className="min-w-0">
                  <h2 className="text-[15px] font-semibold text-ink-2">Barcode type</h2>
                  <p className="mt-1 text-[18px] font-semibold text-ink">
                    {barcodeTypeName(barcode.format)}
                    {typeInfo && <span className="font-normal text-ink-2"> · {typeInfo.description}</span>}
                  </p>
                  <p className="mt-0.5 text-sm text-ink-2">
                    {barcode.guessed
                      ? <>We picked this from the numbers in your &ldquo;{columnLabel(barcodeCol)}&rdquo; column. Check it matches your packaging.</>
                      : <>Printing the numbers in your &ldquo;{columnLabel(barcodeCol)}&rdquo; column.</>}
                  </p>
                </div>
                <Button variant="secondary" onClick={() => setChanging(true)}>Change type</Button>
              </Card>
            )}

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

            {selected.length > 0 && (
              <Card className="p-5">
                <h2 className="mb-2 text-[15px] font-semibold text-ink-2">Text emphasis</h2>
                <div className="divide-y divide-line">
                  {selected.map((c) => (
                    <div key={c} className="flex flex-wrap items-center justify-between gap-3 py-3">
                      <span className="text-[16px] text-ink">{columnLabel(c)}</span>
                      <Segmented label={`${columnLabel(c)} text`} value={styles[c] ?? 'normal'} onChange={(v) => onStyle(c, v)} options={EMPHASIS} />
                    </div>
                  ))}
                </div>
              </Card>
            )}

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
