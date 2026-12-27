import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { LabelImage, Stage, StageProblem } from '../components/LabelStage'
import SheetSettings from '../components/SheetSettings'
import { Button, Card, Segmented } from '../components/ui'
import { columnLabel } from '../utils/fieldRoles'
import { fitMessage } from '../utils/fitMessage'
import { ROLL_PRESETS } from '../utils/rollSizes'

function PresetIcon({ w, h, on }) {
  const s = 26 / Math.max(w, h)
  return (
    <span className="flex h-9 w-12 shrink-0 items-center justify-center" aria-hidden="true">
      <span className={`block rounded-[3px] ${on ? 'bg-accent' : 'bg-line-strong'}`} style={{ width: Math.max(10, w * s * 1.4), height: Math.max(10, h * s * 1.4) }} />
    </span>
  )
}

function MmInput({ id, label, value, onChange, min, max }) {
  return (
    <div>
      <label htmlFor={id} className="mb-2 block text-[15px] font-medium text-ink">{label}</label>
      <div className="flex h-12 items-center rounded-xl border border-line-strong bg-bg px-3.5 hover:border-accent focus-within:border-accent transition-colors">
        <input
          id={id}
          type="number"
          inputMode="decimal"
          min={min}
          max={max}
          step="0.5"
          value={Number.isFinite(value) ? value : ''}
          onChange={(e) => onChange(e.target.value === '' ? NaN : Number(e.target.value))}
          className="w-full min-w-0 bg-transparent text-[16px] text-ink tabular outline-none"
        />
        <span className="text-[15px] text-ink-3">mm</span>
      </div>
    </div>
  )
}

function RollPreview({ layout, row, roll, problem }) {
  const { width, height, gap } = roll
  const scale = Math.min(320 / width, 300 / height)
  const boxW = `min(100%, ${Math.round(width * scale)}px)`
  return (
    <div className="flex w-full justify-center pr-12">
      <div className="relative" style={{ width: boxW }}>
        <div className="mb-3 flex items-center gap-2 text-[13px] font-semibold text-accent-ink" aria-hidden="true">
          <span className="h-px flex-1 bg-accent-line" />{width} mm<span className="h-px flex-1 bg-accent-line" />
        </div>
        <div className="relative">
          {problem
            ? <div className="rounded-lg bg-white" style={{ aspectRatio: `${width} / ${height}` }} />
            : <LabelImage layout={layout} row={row} maxWidth={width * scale} maxHeight={height * scale} className="w-full" />}
          <div className="absolute -right-12 top-0 bottom-0 flex w-10 flex-col items-center text-[13px] font-semibold text-accent-ink" aria-hidden="true">
            <span className="w-px flex-1 bg-accent-line" />
            <span className="py-1 text-center leading-tight">{height}<br />mm</span>
            <span className="w-px flex-1 bg-accent-line" />
          </div>
        </div>
        {gap > 0 && (
          <div className="gap-stripes flex items-center justify-center text-[13px] font-semibold text-accent-ink" style={{ height: Math.max(22, gap * scale) }}>
            {gap} mm gap
          </div>
        )}
        <div className="h-14 rounded-t-lg bg-line-strong/60" aria-hidden="true" />
      </div>
    </div>
  )
}

export default function SizeScreen({
  useSheet, onUseSheet, roll, onRoll, sticker, onSticker, remember, onRemember,
  layout, row, problem, onBack, onContinue,
}) {
  const engineProblem = problem ? null : fitMessage(layout, columnLabel)
  const pitch = Math.round((roll.height + roll.gap) * 10) / 10

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="grid gap-6 lg:gap-10 lg:grid-cols-[1fr_1fr] items-start">
          <div className="space-y-5">
            <div>
              <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight text-ink">What size are your labels?</h1>
              <p className="mt-1.5 text-[15px] sm:text-lg text-ink-2">
                {useSheet ? 'Use the measurements on your sticker pack.' : 'Pick your roll. The size is usually printed on the box.'}
              </p>
            </div>

            <Segmented
              label="What are you printing on?"
              value={useSheet ? 'sheet' : 'roll'}
              onChange={(v) => onUseSheet(v === 'sheet')}
              options={[{ value: 'roll', label: 'Label roll' }, { value: 'sheet', label: 'A4 sticker sheet' }]}
            />

            {useSheet ? (
              <SheetSettings label={sticker.label} sheet={sticker.sheet} onChange={onSticker} />
            ) : (
              <>
                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3" role="radiogroup" aria-label="Common label sizes">
                  {ROLL_PRESETS.map((p) => {
                    const on = p.w === roll.width && p.h === roll.height
                    return (
                      <button
                        key={`${p.w}x${p.h}`}
                        type="button"
                        role="radio"
                        aria-checked={on}
                        onClick={() => onRoll({ width: p.w, height: p.h, gap: p.gap })}
                        className={`flex items-center gap-3 rounded-2xl border px-4 py-4 text-left transition-colors duration-150 ${
                          on ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent hover:bg-surface-2'
                        }`}
                      >
                        <PresetIcon w={p.w} h={p.h} on={on} />
                        <span className="flex-1">
                          <span className="block text-[17px] font-semibold text-ink tabular">{p.w} × {p.h} mm</span>
                          <span className="block text-[15px] text-ink-2">{p.use}</span>
                        </span>
                        {on && (
                          <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-on-accent">
                            <Icon name="check" className="w-4 h-4" strokeWidth={2.5} />
                          </span>
                        )}
                      </button>
                    )
                  })}
                </div>

                <Card className="p-5">
                  <h2 className="mb-4 text-[15px] font-semibold text-ink-2">Custom size</h2>
                  <div className="grid grid-cols-3 gap-3">
                    <MmInput id="roll-width" label="Width" value={roll.width} min={10} max={300} onChange={(width) => onRoll({ width })} />
                    <MmInput id="roll-height" label="Height" value={roll.height} min={10} max={300} onChange={(height) => onRoll({ height })} />
                    <MmInput id="roll-gap" label="Gap" value={roll.gap} min={0} max={20} onChange={(gap) => onRoll({ gap })} />
                  </div>
                  <p className="mt-4 text-sm leading-relaxed text-ink-2">
                    Width is across the roll, height is along it. Gap is usually 2–3 mm: measure from the bottom of one
                    label to the top of the next. A wrong gap makes labels drift down the roll.
                  </p>
                  {problem && <p role="alert" className="mt-3 text-[15px] font-semibold text-danger">{problem}</p>}
                </Card>
              </>
            )}
          </div>

          <div className="lg:sticky lg:top-24">
            <Stage
              header={useSheet ? 'Sticker preview' : 'Roll preview'}
              headerRight={useSheet ? `${sticker.label.width} × ${sticker.label.height} mm sticker` : !problem && `Pitch ${pitch} mm (label + gap)`}
              bodyClass="min-h-[300px] lg:min-h-[560px]"
            >
              {engineProblem && <StageProblem>{engineProblem}</StageProblem>}
              {!engineProblem && (useSheet
                ? !problem && <LabelImage layout={layout} row={row} maxWidth={360} maxHeight={320} />
                : <RollPreview layout={layout} row={row} roll={roll} problem={problem} />)}
            </Stage>
          </div>
        </div>
      </div>

      <ActionBar
        onBack={onBack}
        extra={(
          <label className="flex items-center gap-2.5 rounded-lg px-2 py-2 text-[15px] text-ink-2 hover:text-ink cursor-pointer select-none">
            <input type="checkbox" checked={remember} onChange={(e) => onRemember(e.target.checked)} className="h-5 w-5 accent-[#FFD700]" />
            <span className="hidden min-[420px]:inline">Remember this size</span>
            <span className="min-[420px]:hidden">Remember</span>
          </label>
        )}
      >
        <Button variant="primary" size="lg" onClick={onContinue} disabled={Boolean(problem)} className="flex-1 sm:flex-none">
          Continue <Icon name="arrowRight" className="w-5 h-5" strokeWidth={2.25} />
        </Button>
      </ActionBar>
    </>
  )
}
