import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { LabelImage, LiveDot, Stage, StageProblem } from '../components/LabelStage'
import { Button } from '../components/ui'
import { columnLabel } from '../utils/fieldRoles'
import { fitMessage } from '../utils/fitMessage'

export default function LayoutScreen({ layouts, active, onSelect, row, onBack, onContinue }) {
  const { width, height } = active.dimensions
  const problem = fitMessage(active, columnLabel)

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="grid gap-6 lg:gap-10 lg:grid-cols-[1fr_1fr] items-start">
          <div className="space-y-5">
            <div>
              <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight text-ink">Pick a layout</h1>
              <p className="mt-1.5 text-[15px] sm:text-lg text-ink-2">Each option shows your real data from row 1.</p>
            </div>

            <div role="radiogroup" aria-label="Label layout" className="space-y-3">
              {layouts.map((layout) => {
                const on = layout.id === active.id
                const why = fitMessage(layout, columnLabel)
                return (
                  <button
                    key={layout.id}
                    type="button"
                    role="radio"
                    aria-checked={on}
                    onClick={() => onSelect(layout.id)}
                    className={`flex w-full items-center gap-4 sm:gap-5 rounded-2xl border p-3 sm:p-4 text-left transition-colors duration-150 ${
                      on ? 'border-accent bg-accent-soft' : 'border-line bg-surface hover:border-accent hover:bg-surface-2'
                    }`}
                  >
                    <span className="flex w-28 sm:w-40 shrink-0 items-center justify-center rounded-xl bg-bg p-2 sm:p-2.5 border border-line">
                      {why
                        ? <span className="flex aspect-[4/3] w-full items-center justify-center rounded-md bg-surface-2 text-center text-[13px] text-ink-2 px-2">Does not fit</span>
                        : <LabelImage layout={layout} row={row} maxWidth={150} maxHeight={110} className="w-full" title={`${layout.name} example`} />}
                    </span>
                    <span className="flex-1 min-w-0">
                      <span className="flex flex-wrap items-center gap-2">
                        <span className="text-[17px] sm:text-lg font-semibold text-ink">{layout.name}</span>
                        {layout.id === 'price-tag' && (
                          <span className="rounded-full bg-accent-soft border border-accent-line px-2.5 py-0.5 text-[13px] font-semibold text-accent-ink">
                            Recommended for retail
                          </span>
                        )}
                      </span>
                      <span className="mt-1 block text-[15px] leading-snug text-ink-2">{why ?? layout.description}</span>
                    </span>
                    <span
                      aria-hidden="true"
                      className={`flex h-6 w-6 shrink-0 items-center justify-center rounded-full border-2 ${on ? 'border-accent' : 'border-line-strong'}`}
                    >
                      {on && <span className="h-3 w-3 rounded-full bg-accent" />}
                    </span>
                  </button>
                )
              })}
            </div>
          </div>

          <div className="lg:sticky lg:top-24">
            <Stage header={<><LiveDot />Live preview</>} headerRight={`${active.name} · ${width} × ${height} mm`} bodyClass="min-h-[300px] lg:min-h-[560px]">
              {problem ? <StageProblem>{problem}</StageProblem> : row && <LabelImage layout={active} row={row} maxWidth={460} maxHeight={400} />}
            </Stage>
          </div>
        </div>
      </div>

      <ActionBar onBack={onBack}>
        <Button variant="primary" size="lg" onClick={onContinue} disabled={Boolean(problem)} className="flex-1 sm:flex-none">
          Continue <Icon name="arrowRight" className="w-5 h-5" strokeWidth={2.25} />
        </Button>
      </ActionBar>
    </>
  )
}
