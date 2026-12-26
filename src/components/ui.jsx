import { useEffect, useId, useRef } from 'react'
import { Icon } from './icons'

const BASE = 'inline-flex items-center justify-center gap-2 rounded-xl font-semibold transition-all duration-150 active:scale-[0.98] disabled:opacity-50 disabled:active:scale-100 select-none'

const VARIANTS = {
  // Filled yellow: the one main action on a screen
  primary: 'bg-accent text-on-accent hover:bg-accent-hover hover:shadow-[0_0_0_4px_rgba(255,215,0,0.18)] disabled:hover:bg-accent disabled:hover:shadow-none',
  // Thin yellow border, fills on hover
  secondary: 'border border-accent-ink bg-surface text-ink hover:border-accent hover:bg-surface-2 disabled:hover:border-accent-ink disabled:hover:bg-surface',
  // Quiet, for Back
  ghost: 'text-ink-2 hover:text-ink hover:bg-surface-2',
}

const SIZES = {
  sm: 'h-9 px-3 text-sm',
  md: 'h-11 px-4 text-[15px]',
  lg: 'h-12 sm:h-14 px-5 sm:px-6 text-base sm:text-[17px]',
}

export function Button({ variant = 'secondary', size = 'md', className = '', children, ...props }) {
  return (
    <button type="button" className={`${BASE} ${VARIANTS[variant]} ${SIZES[size]} ${className}`} {...props}>
      {children}
    </button>
  )
}

export function IconButton({ label, icon, className = '', iconClass = 'w-5 h-5', ...props }) {
  return (
    <button
      type="button"
      aria-label={label}
      title={label}
      className={`inline-flex items-center justify-center rounded-xl border border-line-strong bg-surface text-ink hover:border-accent hover:bg-surface-2 transition-colors duration-150 active:scale-[0.97] disabled:opacity-40 disabled:hover:border-line-strong disabled:hover:bg-surface ${className}`}
      {...props}
    >
      <Icon name={icon} className={iconClass} />
    </button>
  )
}

/** Text-styled action. Underlines on hover so it reads as a link. */
export function TextButton({ className = '', tone = 'accent', children, ...props }) {
  const color = tone === 'accent' ? 'text-accent-ink' : 'text-ink-2 hover:text-ink'
  return (
    <button
      type="button"
      className={`font-semibold underline-offset-4 decoration-2 hover:underline rounded ${color} ${className}`}
      {...props}
    >
      {children}
    </button>
  )
}

export function Card({ className = '', children, ...props }) {
  return (
    <div className={`rounded-2xl border border-line bg-surface ${className}`} {...props}>
      {children}
    </div>
  )
}

export function Toggle({ checked, onChange, label, describedBy }) {
  return (
    <button
      type="button"
      role="switch"
      aria-checked={checked}
      aria-label={label}
      aria-describedby={describedBy}
      onClick={() => onChange(!checked)}
      className={`relative inline-flex h-8 w-14 shrink-0 items-center rounded-full border transition-colors duration-150 ${
        checked ? 'bg-accent border-accent hover:bg-accent-hover' : 'bg-surface-2 border-line-strong hover:border-accent'
      }`}
    >
      <span
        className={`inline-block h-6 w-6 rounded-full transition-transform duration-150 ${
          checked ? 'translate-x-[26px] bg-[#111]' : 'translate-x-[3px] bg-ink-3'
        }`}
      />
    </button>
  )
}

export function Segmented({ value, onChange, options, label, size = 'md' }) {
  return (
    <div role="radiogroup" aria-label={label} className="inline-flex rounded-xl border border-line bg-bg p-1 gap-1">
      {options.map((o) => {
        const active = o.value === value
        return (
          <button
            key={o.value}
            type="button"
            role="radio"
            aria-checked={active}
            onClick={() => onChange(o.value)}
            className={`rounded-lg font-medium transition-colors duration-150 ${size === 'sm' ? 'px-3 h-8 text-[13px]' : 'px-3.5 h-9 text-sm'} ${
              active ? 'bg-surface-2 text-ink shadow-sm ring-1 ring-accent-ink' : 'text-ink-2 hover:text-ink hover:bg-surface-2'
            }`}
          >
            {o.label}
          </button>
        )
      })}
    </div>
  )
}

/** Centred modal on every screen size. Esc and the close button call onClose. */
export function Modal({ title, onClose, children, footer, size = 'md' }) {
  const id = useId()
  const panel = useRef(null)

  useEffect(() => {
    const previous = document.activeElement
    panel.current?.focus()
    const onKey = (e) => { if (e.key === 'Escape') onClose?.() }
    document.addEventListener('keydown', onKey)
    const { overflow } = document.body.style
    document.body.style.overflow = 'hidden'
    return () => {
      document.removeEventListener('keydown', onKey)
      document.body.style.overflow = overflow
      previous?.focus?.()
    }
  }, [onClose])

  const width = size === 'lg' ? 'max-w-3xl' : size === 'sm' ? 'max-w-md' : 'max-w-xl'
  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/70 backdrop-blur-sm" onMouseDown={(e) => { if (e.target === e.currentTarget) onClose?.() }}>
      <div
        ref={panel}
        role="dialog"
        aria-modal="true"
        aria-labelledby={id}
        tabIndex={-1}
        className={`w-full ${width} max-h-[88vh] flex flex-col rounded-2xl border border-line bg-surface shadow-card outline-none`}
      >
        <div className="flex items-start justify-between gap-4 px-5 sm:px-6 pt-5 pb-4 border-b border-line">
          <h2 id={id} className="text-lg sm:text-xl font-bold text-ink">{title}</h2>
          {onClose && <IconButton label="Close" icon="close" onClick={onClose} className="w-9 h-9 -mr-1 -mt-1" iconClass="w-4 h-4" />}
        </div>
        <div className="overflow-y-auto px-5 sm:px-6 py-5 text-ink-2 text-[15px] leading-relaxed">{children}</div>
        {footer && <div className="px-5 sm:px-6 py-4 border-t border-line flex flex-wrap justify-end gap-3">{footer}</div>}
      </div>
    </div>
  )
}

export function Select({ id, value, onChange, children, className = '' }) {
  return (
    <select
      id={id}
      value={value}
      onChange={(e) => onChange(e.target.value)}
      className={`w-full h-11 rounded-xl border border-line-strong bg-surface px-3 text-[15px] text-ink hover:border-accent focus:border-accent outline-none transition-colors ${className}`}
    >
      {children}
    </select>
  )
}

/** Small status pill, e.g. NEW */
export function Badge({ children, className = '' }) {
  return (
    <span className={`inline-flex items-center rounded-full bg-accent px-2 py-0.5 text-[13px] font-bold leading-none text-on-accent ${className}`}>
      {children}
    </span>
  )
}
