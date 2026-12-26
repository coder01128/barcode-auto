import { useId } from 'react'
import { Icon } from './icons'
import { BARCODE_TYPES } from '../utils/barcodeUtils'

/**
 * The barcode type as a row of cards, always on screen: the choice people
 * must check before designing labels. Made barcodes offer only the types the
 * app can make; barcodes from the file offer every type and mark the one the
 * numbers look like.
 */
export default function BarcodeTypePicker({
  mode, value, onChange, detected, remember, onRemember, columns = 'sm:grid-cols-2 xl:grid-cols-4',
}) {
  const name = useId()
  const types = BARCODE_TYPES.filter((t) => mode === 'existing' || t.canGenerate)
  const badge = (id) => {
    if (mode === 'existing' && id === detected) return 'Matches your numbers'
    if (mode === 'generate' && id === 'ean13') return 'Most shop tills'
    if (BARCODE_TYPES.find((t) => t.id === id)?.twoD) return 'New: 2D'
    return null
  }

  return (
    <div>
      <div role="radiogroup" aria-label="Barcode type" className={`grid gap-3 ${columns}`}>
        {types.map((t) => {
          const on = t.id === value
          const note = badge(t.id)
          return (
            <label
              key={t.id}
              className={`relative flex cursor-pointer flex-col rounded-xl border-2 px-4 py-3.5 transition-colors duration-150 ${
                on ? 'border-accent bg-accent-soft' : 'border-line-strong bg-surface hover:border-accent hover:bg-surface-2'
              }`}
            >
              <input
                type="radio"
                name={name}
                value={t.id}
                checked={on}
                onChange={() => onChange(t.id)}
                className="sr-only"
              />
              <span className="flex items-center justify-between gap-2">
                <span className="text-[17px] font-bold text-ink">{t.name}</span>
                <span
                  aria-hidden="true"
                  className={`flex h-5 w-5 shrink-0 items-center justify-center rounded-full border-2 ${
                    on ? 'border-accent bg-accent text-on-accent' : 'border-line-strong'
                  }`}
                >
                  {on && <Icon name="check" className="w-3 h-3" strokeWidth={3.5} />}
                </span>
              </span>
              <span className="mt-0.5 text-sm text-ink-2">{t.description}</span>
              {note && <span className="mt-2 self-start rounded-full bg-accent px-2 py-0.5 text-[13px] font-bold text-on-accent">{note}</span>}
            </label>
          )
        })}
      </div>

      {onRemember && (
        <label className="mt-4 inline-flex cursor-pointer items-center gap-2.5 text-[15px] text-ink">
          <input
            type="checkbox"
            checked={remember}
            onChange={(e) => onRemember(e.target.checked)}
            className="h-5 w-5 cursor-pointer accent-[#FFD700]"
          />
          Remember this type for next time
        </label>
      )}
    </div>
  )
}
