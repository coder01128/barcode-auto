import { useId, useMemo, useState } from 'react'
import { Segmented, Select, Toggle } from './ui'
import { barcodeTypeName } from '../utils/barcodeUtils'
import { columnLabel } from '../utils/fieldRoles'
import { DEFAULT_DOMAIN, GS1_FIELDS, describeDate, linearForGtin, normalizeDomain, normalizeGtin, parseGs1Date } from '../utils/gs1'
import { layoutLabel } from '../utils/layoutEngine'

const DATE_ORDER = [
  { value: 'day', label: 'Day first (31/01/2027)' },
  { value: 'month', label: 'Month first (01/31/2027)' },
]

/**
 * Settings for GS1 DataMatrix and GS1 Digital Link QR: dual marking, the
 * columns that go in the code, how dates are written, and the QR's web address.
 */
export default function Gs1Panel({ format, gs1, onGs1, headers, barcodeCol, rows, inStoreCount, layout }) {
  const ids = { dual: useId(), domain: useId(), domainHelp: useId() }
  const fieldIds = { bestBefore: useId(), expiry: useId(), lot: useId(), serial: useId() }
  const [domainText, setDomainText] = useState(gs1.domain === DEFAULT_DOMAIN ? '' : gs1.domain)
  const domainOk = normalizeDomain(domainText) !== null

  const options = useMemo(
    () => headers.filter((h) => h !== barcodeCol).sort((a, b) => columnLabel(a).localeCompare(columnLabel(b))),
    [headers, barcodeCol],
  )

  const firstGtin = rows.map((r) => normalizeGtin(r[barcodeCol])).find((g) => g.gtin)
  const linearName = barcodeTypeName(firstGtin ? linearForGtin(firstGtin.gtin).type : 'ean13')

  // How the first filled date reads, so people can check day and month are the right way round
  const dateCol = gs1.expiry || gs1.bestBefore
  const firstDate = dateCol ? rows.map((r) => String(r[dateCol] ?? '').trim()).find(Boolean) : null
  const readAs = firstDate ? parseGs1Date(firstDate, gs1.dayFirst !== false) : null

  // What the preview's code turned out like on this label size
  const code = useMemo(() => {
    if (!layout?.fits || !rows[0]) return null
    return layoutLabel(layout, rows[0]).find((el) => el.type === 'matrix') ?? null
  }, [layout, rows])

  const commitDomain = (text) => {
    const domain = normalizeDomain(text)
    if (domain !== null) onGs1({ domain })
  }

  return (
    <div className="mt-5 border-t border-line pt-5 space-y-5">
      <div className="flex items-start justify-between gap-4">
        <div>
          <h3 className="text-[16px] font-semibold text-ink">Also print the {linearName} barcode</h3>
          <p id={ids.dual} className="mt-0.5 text-sm text-ink-2">
            Shops are still changing their scanners, so GS1 asks for both codes side by side for now.
            Turn this off for labels only your own scanners read.
          </p>
        </div>
        <Toggle checked={gs1.dual} onChange={(dual) => onGs1({ dual })} label={`Also print the ${linearName} barcode`} describedBy={ids.dual} />
      </div>

      <div>
        <h3 className="text-[16px] font-semibold text-ink">Extra data in the code</h3>
        <p className="mt-0.5 mb-3 text-sm text-ink-2">Optional. Pick the column for each one, or leave it out.</p>
        <div className="grid gap-3 sm:grid-cols-2">
          {GS1_FIELDS.map((f) => (
            <div key={f.key}>
              <label htmlFor={fieldIds[f.key]} className="mb-1 block text-sm font-semibold text-ink">{f.name}</label>
              <Select id={fieldIds[f.key]} value={gs1[f.key] ?? ''} onChange={(v) => onGs1({ [f.key]: v || null })}>
                <option value="">Not in the code</option>
                {options.map((h) => <option key={h} value={h}>{columnLabel(h)}</option>)}
              </Select>
            </div>
          ))}
        </div>
      </div>

      {dateCol && (
        <div>
          {!gs1.dayFirstSettled && (
            <div className="mb-2">
              <p className="mb-2 text-sm font-semibold text-ink">Your dates are written</p>
              <Segmented
                label="How dates are written"
                value={gs1.dayFirst === false ? 'month' : 'day'}
                onChange={(v) => onGs1({ dayFirst: v === 'day' })}
                options={DATE_ORDER}
                size="sm"
              />
            </div>
          )}
          {readAs && (
            <p className="text-sm text-ink-2">
              {readAs.error
                ? <>First date, &ldquo;{firstDate}&rdquo;, {readAs.error}.</>
                : <>First date reads as <span className="font-semibold text-ink">{describeDate(readAs.date)}</span>.</>}
            </p>
          )}
        </div>
      )}

      {format === 'gs1qr' && (
        <div>
          <label htmlFor={ids.domain} className="mb-1 block text-sm font-semibold text-ink">Web address the code opens</label>
          <input
            id={ids.domain}
            type="text"
            inputMode="url"
            placeholder={DEFAULT_DOMAIN}
            value={domainText}
            onChange={(e) => { setDomainText(e.target.value); commitDomain(e.target.value) }}
            aria-describedby={ids.domainHelp}
            aria-invalid={!domainOk}
            className={`w-full h-11 rounded-xl border bg-surface px-3 text-[15px] text-ink placeholder:text-ink-2 outline-none transition-colors hover:border-accent focus:border-accent ${
              domainOk ? 'border-line-strong' : 'border-danger'
            }`}
          />
          <p id={ids.domainHelp} className="mt-1 text-sm text-ink-2">
            {domainOk
              ? <>Leave empty for GS1&rsquo;s own address, which works for any registered product number. Use your own only if it is set up for GS1 Digital Link.</>
              : <span className="text-danger">That is not a web address. Try something like shop.example.com.</span>}
          </p>
        </div>
      )}

      {inStoreCount > 0 && (
        <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink">
          {inStoreCount === rows.length ? 'All' : inStoreCount} of your product numbers start with 2. Those are in-store numbers:
          they scan on your own tills, but other shops{format === 'gs1qr' ? ' and GS1’s web address' : ''} will not know them.
        </p>
      )}

      {code?.fellBack && (
        <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink">
          A QR code with this link is too big for this label, so it prints as a Data Matrix holding the same link.
          Tills and phone cameras read both. Pick a bigger label to get the QR.
        </p>
      )}
      {code?.belowRetail && (
        <p className="rounded-xl bg-surface-2 px-4 py-3 text-sm text-ink">
          On this label the code&rsquo;s squares are {code.module.toFixed(2)} mm, smaller than the 0.4 mm GS1 asks for at shop tills.
          Camera scanners read it. For products sold in other shops, pick a bigger label.
        </p>
      )}
    </div>
  )
}
