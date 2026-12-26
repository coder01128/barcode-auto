import LabelSvg from './LabelSvg'
import { Icon } from './icons'

/** One label drawn by the PDF layout engine, scaled to fit the box. */
export function LabelImage({ layout, row, maxWidth = 420, maxHeight = 360, className = '', title }) {
  const { width, height } = layout.dimensions
  const scale = Math.min(maxWidth / width, maxHeight / height)
  return (
    <div
      className={`overflow-hidden rounded-lg bg-white shadow-card ring-1 ring-black/5 ${className}`}
      style={{ width: `min(100%, ${Math.round(width * scale)}px)`, aspectRatio: `${width} / ${height}` }}
    >
      <LabelSvg layout={layout} row={row} width="100%" height="100%" role="img" aria-label={title ?? 'Label preview'} style={{ display: 'block' }} />
    </div>
  )
}

/** Dotted preview panel with a header bar. */
export function Stage({ header, headerRight, children, footer, className = '', bodyClass = 'min-h-[300px] lg:min-h-[520px]' }) {
  return (
    <section className={`rounded-2xl border border-line bg-surface overflow-hidden ${className}`}>
      {(header || headerRight) && (
        <div className="flex flex-wrap items-center justify-between gap-3 border-b border-line px-4 sm:px-6 py-3.5 min-h-16">
          <div className="text-[15px] font-semibold text-ink">{header}</div>
          {headerRight && <div className="text-[13px] sm:text-sm text-ink-2">{headerRight}</div>}
        </div>
      )}
      <div className={`dot-grid flex flex-col items-center justify-center gap-4 px-4 sm:px-8 py-8 ${bodyClass}`}>
        {children}
        {footer}
      </div>
    </section>
  )
}

export function LiveDot() {
  return <span aria-hidden="true" className="inline-block h-2 w-2 rounded-full bg-ok mr-2 align-middle" />
}

export function StageProblem({ children }) {
  return (
    <div role="alert" className="max-w-md rounded-xl border-2 border-danger bg-surface p-4 text-[15px] text-ink flex gap-3">
      <Icon name="warning" className="w-5 h-5 text-danger mt-0.5" />
      <p>{children}</p>
    </div>
  )
}

/** ‹ Row 1 of 10 › */
export function Pager({ index, count, onChange, noun = 'Row' }) {
  if (count < 1) return null
  return (
    <div className="flex items-center gap-2">
      <button
        type="button"
        onClick={() => onChange(Math.max(0, index - 1))}
        disabled={index === 0}
        aria-label={`Previous ${noun.toLowerCase()}`}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong text-ink hover:border-accent hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:bg-transparent"
      >
        <Icon name="chevronLeft" className="w-4 h-4" />
      </button>
      <span className="min-w-[7.5rem] text-center text-sm text-ink-2 tabular" aria-live="polite">
        {noun} {index + 1} of {count}
      </span>
      <button
        type="button"
        onClick={() => onChange(Math.min(count - 1, index + 1))}
        disabled={index >= count - 1}
        aria-label={`Next ${noun.toLowerCase()}`}
        className="flex h-9 w-9 items-center justify-center rounded-lg border border-line-strong text-ink hover:border-accent hover:bg-surface-2 transition-colors disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:bg-transparent"
      >
        <Icon name="chevronRight" className="w-4 h-4" />
      </button>
    </div>
  )
}
