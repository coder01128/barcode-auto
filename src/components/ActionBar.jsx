import { Icon } from './icons'

/**
 * Back / Continue bar pinned to the bottom of every step.
 * `aside` sits left of the main action on wide screens (e.g. a label count).
 * `extra` are secondary actions; on phones they shrink to icon buttons.
 */
export default function ActionBar({ onBack, backLabel = 'Back', aside, extra, children }) {
  return (
    <div className="fixed inset-x-0 bottom-0 z-30 border-t border-line bg-bg/95 backdrop-blur-md pb-[env(safe-area-inset-bottom)]">
      <div className="mx-auto flex h-20 sm:h-24 max-w-6xl items-center gap-3 px-4 sm:px-6 lg:px-8">
        {onBack && (
          <>
            <button
              type="button"
              onClick={onBack}
              aria-label={backLabel}
              className="sm:hidden flex h-12 w-12 shrink-0 items-center justify-center rounded-xl border border-line-strong bg-surface text-ink hover:border-accent hover:bg-surface-2 transition-colors"
            >
              <Icon name="chevronLeft" />
            </button>
            <button
              type="button"
              onClick={onBack}
              className="hidden sm:inline-flex items-center gap-2 h-11 rounded-xl px-3 -ml-3 text-[16px] font-medium text-ink-2 hover:text-ink hover:bg-surface-2 transition-colors"
            >
              <Icon name="chevronLeft" className="w-4 h-4" strokeWidth={2.25} />
              {backLabel}
            </button>
          </>
        )}
        <div className="flex flex-1 items-center justify-end gap-3 min-w-0">
          {aside && <div className="hidden md:block text-[15px] text-ink-2 text-right truncate">{aside}</div>}
          {extra}
          {children}
        </div>
      </div>
    </div>
  )
}

/** Room at the bottom of a step so the pinned bar never covers content. */
export const ACTION_BAR_SPACE = 'pb-32 sm:pb-36'
