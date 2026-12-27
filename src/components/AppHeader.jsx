import { Icon, LogoMark } from './icons'
import { STEP_NAMES } from '../utils/steps'

function StepDot({ index, state }) {
  if (state === 'done') {
    return (
      <span className="flex h-7 w-7 items-center justify-center rounded-full bg-accent text-on-accent">
        <Icon name="check" className="w-4 h-4" strokeWidth={2.5} />
      </span>
    )
  }
  return (
    <span
      className={`flex h-7 w-7 items-center justify-center rounded-full border-2 text-[13px] font-bold tabular ${
        state === 'current' ? 'border-accent text-accent-ink' : 'border-line-strong text-ink-3'
      }`}
    >
      {index + 1}
    </span>
  )
}

/** Desktop stepper. Steps already reached can be clicked to go back to them. */
function Stepper({ step, reached, onStep }) {
  return (
    <nav aria-label="Progress">
      <ol className="flex items-center">
        {STEP_NAMES.map((name, i) => {
          const state = i < step ? 'done' : i === step ? 'current' : 'todo'
          const clickable = i !== step && i <= reached
          const content = (
            <>
              <StepDot index={i} state={state} />
              <span className={`text-sm ${state === 'current' ? 'font-semibold text-ink' : state === 'done' ? 'text-ink-2' : 'text-ink-3'}`}>
                {name}
              </span>
            </>
          )
          return (
            <li key={name} className="flex items-center">
              {i > 0 && <span aria-hidden="true" className={`mx-2.5 h-0.5 w-6 rounded ${i <= step ? 'bg-accent' : 'bg-line-strong'}`} />}
              {clickable ? (
                <button
                  type="button"
                  onClick={() => onStep(i)}
                  className="flex items-center gap-2 rounded-lg px-1.5 py-1 -mx-1.5 hover:bg-surface-2 transition-colors"
                  aria-label={`${name}, step ${i + 1}${state === 'done' ? ', done' : ''}. Go to this step`}
                >
                  {content}
                </button>
              ) : (
                <span className="flex items-center gap-2 px-1.5 py-1 -mx-1.5" aria-current={i === step ? 'step' : undefined}>
                  {content}
                </span>
              )}
            </li>
          )
        })}
      </ol>
    </nav>
  )
}

/** Phones and small tablets: "Step 3 of 6 · Fields" with a 6-part bar. */
function CompactStepper({ step }) {
  const next = STEP_NAMES[step + 1]
  return (
    <div className="pb-3">
      <div className="flex items-baseline justify-between gap-3 text-[15px]">
        <p aria-live="polite">
          <span className="text-ink-2">Step {step + 1} of 6 · </span>
          <span className="font-semibold text-ink">{STEP_NAMES[step]}</span>
        </p>
        {next && <span className="text-[13px] text-ink-3">Next: {next}</span>}
      </div>
      <div className="mt-2.5 grid grid-cols-6 gap-1.5" aria-hidden="true">
        {STEP_NAMES.map((name, i) => (
          <span key={name} className={`h-1.5 rounded-full ${i <= step ? 'bg-accent' : 'bg-line-strong'}`} />
        ))}
      </div>
    </div>
  )
}

function PrivacyPill({ compact }) {
  return (
    <span
      className={`inline-flex items-center gap-2 rounded-full border border-line px-3.5 h-9 text-sm text-ink-2 ${compact ? 'min-[1400px]:px-3.5' : ''}`}
      title="Files never leave your device"
    >
      <Icon name="shield" className="w-4 h-4 text-ok" />
      <span className={compact ? 'sr-only min-[1400px]:not-sr-only' : ''}>Files never leave your device</span>
    </span>
  )
}

export default function AppHeader({ step, reached, onStep, onHome, labelsLeft, freeLimit, dark, onToggleTheme }) {
  const inFlow = step > 0
  return (
    <header className="sticky top-0 z-40 border-b border-line bg-bg/90 backdrop-blur-md">
      <div className="mx-auto max-w-[1440px] px-4 sm:px-6 lg:px-8">
        <div className="flex h-16 items-center gap-4">
          <button
            type="button"
            onClick={onHome}
            className="flex items-center gap-2.5 rounded-xl pr-2 -ml-1 pl-1 py-1 hover:bg-surface-2 transition-colors"
            aria-label="BarcodeAuto, start again"
          >
            <LogoMark />
            <span className="flex flex-col items-start leading-tight">
              <span className="text-[17px] font-bold tracking-tight text-ink">BarcodeAuto</span>
              {labelsLeft !== Infinity && (
                <span className="text-[13px] font-medium text-accent-ink tabular">
                  {labelsLeft} of {freeLimit} free labels left
                </span>
              )}
            </span>
          </button>

          <div className="flex-1 flex justify-center">
            {inFlow && (
              <div className="hidden min-[1200px]:block">
                <Stepper step={step} reached={reached} onStep={onStep} />
              </div>
            )}
          </div>

          <div className="flex items-center gap-2">
            <div className={inFlow ? 'hidden md:block' : 'hidden sm:block'}>
              <PrivacyPill compact={inFlow} />
            </div>
            <button
              type="button"
              onClick={onToggleTheme}
              aria-label={dark ? 'Switch to light mode' : 'Switch to dark mode'}
              title={dark ? 'Light mode' : 'Dark mode'}
              className="flex h-10 w-10 items-center justify-center rounded-xl border border-line text-ink-2 hover:text-ink hover:border-accent hover:bg-surface-2 transition-colors"
            >
              <Icon name={dark ? 'sun' : 'moon'} />
            </button>
          </div>
        </div>

        {inFlow && (
          <div className="min-[1200px]:hidden">
            <CompactStepper step={step} />
          </div>
        )}
      </div>
    </header>
  )
}
