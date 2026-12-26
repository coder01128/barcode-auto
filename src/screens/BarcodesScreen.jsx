import { useState } from 'react'
import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import BarcodeChangeModal from '../components/BarcodeChangeModal'
import BarcodeTypePicker from '../components/BarcodeTypePicker'
import { Badge, Button, IconButton, Modal, TextButton } from '../components/ui'
import { IN_STORE_PREFIX, barcodeTypeName as typeName } from '../utils/barcodeUtils'
import { columnLabel, findQtyCol, formatPrice, groupDigits, isImageCol } from '../utils/fieldRoles'

const PREVIEW_ROWS = 5
const MAX_SHOWN = 1000


function Gs1Modal({ format, onClose }) {
  return (
    <Modal title="In-store barcodes, explained" onClose={onClose} footer={<Button variant="primary" onClick={onClose}>Got it</Button>}>
      <p>
        These barcodes scan perfectly on your own tills, shelves and stock system. That is exactly what the
        {format === 'ean13' ? ' "20"' : ' "2"'} prefix is set aside for, and it is why you do not need a GS1
        membership to use them.
      </p>
      <p className="mt-3">
        What they will not do is identify your product in someone else&apos;s shop. If another retailer is going to
        sell your product, it needs a barcode bought from GS1 (GS1 South Africa for local products). If you are
        labelling your own stock, you are sorted.
      </p>
    </Modal>
  )
}

export default function BarcodesScreen({
  config, headers, rows, barcodeCol, excludedCount, duplicateCount, code39Stripped,
  pendingIssues, onApplyConfig, typePicker, onReviewIssues, onDownloadXlsx, onBack, onContinue,
}) {
  const [showAll, setShowAll] = useState(false)
  const [modal, setModal] = useState(null)
  const generated = config.mode === 'generate'
  const qtyCol = findQtyCol(headers)
  const priceCol = config.priceCol
  const others = headers.filter((h) => h !== barcodeCol && !isImageCol(h))
  const shown = rows.slice(0, showAll ? MAX_SHOWN : PREVIEW_ROWS)
  const alignRight = (h) => h === qtyCol || h === priceCol
  const cell = (row, h) => (h === priceCol ? formatPrice(row[h]) : String(row[h] ?? ''))
  const showGs1 = generated && IN_STORE_PREFIX[config.format]

  // Column widths follow how long their values usually are, so names get room
  const weights = Object.fromEntries(others.map((h) => {
    const sample = rows.slice(0, 50).map((r) => cell(r, h).length)
    const typical = sample.length ? sample.reduce((a, b) => a + b, 0) / sample.length : 0
    return [h, Math.min(28, Math.max(5, typical, columnLabel(h).length * 0.8))]
  }))
  const totalWeight = Object.values(weights).reduce((a, b) => a + b, 0) || 1

  const title = generated
    ? rows.length === 1 ? 'Your barcode is ready' : 'Your barcodes are ready'
    : 'We found your barcodes'
  const subtitle = generated
    ? `${rows.length} ${duplicateCount === 0 ? 'unique ' : ''}${typeName(config.format)} barcode${rows.length === 1 ? '' : 's'}, added as a new column. Nothing else in your file changed.`
    : `${rows.length} barcode${rows.length === 1 ? '' : 's'} in your "${columnLabel(barcodeCol)}" column.`

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="flex flex-col lg:flex-row lg:items-end lg:justify-between gap-5">
          <div className="flex items-start gap-3.5">
            <span className="mt-1 flex h-10 w-10 sm:h-11 sm:w-11 shrink-0 items-center justify-center rounded-full bg-ok-soft text-ok">
              <Icon name="check" className="w-5 h-5" strokeWidth={2.5} />
            </span>
            <div>
              <h1 className="text-[28px] sm:text-4xl font-bold tracking-tight text-ink">{title}</h1>
              <p className="mt-1.5 text-[15px] sm:text-lg text-ink-2">{subtitle}</p>
              {(excludedCount > 0 || duplicateCount > 0) && (
                <p className="mt-1 text-[15px] text-ink-2">
                  {excludedCount > 0 && `${excludedCount} row${excludedCount === 1 ? '' : 's'} left out. `}
                  {duplicateCount > 0 && `${duplicateCount} rows share a barcode with another row, as you chose.`}
                </p>
              )}
            </div>
          </div>
        </div>

        <section aria-labelledby="type-heading" className="mt-6 rounded-2xl border-2 border-accent-line bg-surface p-5 sm:p-6">
          <div className="mb-4 flex flex-wrap items-start justify-between gap-x-6 gap-y-2">
            <div>
              <h2 id="type-heading" className="text-xl sm:text-2xl font-bold tracking-tight text-ink">Choose your barcode type</h2>
              <p className="mt-1 text-[15px] text-ink-2">
                {generated
                  ? 'Check this before you design your labels. The barcodes below change to match.'
                  : 'We picked the type your numbers look like. Check it matches your packaging.'}
              </p>
            </div>
            <TextButton onClick={() => setModal('change')} className="text-[15px]">
              {generated ? `Made from ${columnLabel(config.sourceCol)}` : `From ${columnLabel(barcodeCol)}`} · Change
            </TextButton>
          </div>
          <BarcodeTypePicker mode={config.mode} {...typePicker} />
        </section>

        {code39Stripped && (
          <p className="mt-5 rounded-xl border border-line-strong bg-surface px-4 py-3 text-[15px] text-ink-2">
            Some values had characters Code 39 cannot hold. Those characters were left out of the barcode.
          </p>
        )}

        {pendingIssues > 0 && (
          <div role="alert" className="mt-5 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border-2 border-danger bg-surface px-4 py-3">
            <Icon name="warning" className="w-5 h-5 text-danger" />
            <p className="flex-1 text-[15px] text-ink">{pendingIssues} row{pendingIssues === 1 ? '' : 's'} need attention before they can print.</p>
            <Button variant="secondary" size="sm" onClick={onReviewIssues}>Review rows</Button>
          </div>
        )}

        {showGs1 && (
          <div className="mt-6 flex flex-col sm:flex-row sm:items-center gap-3 rounded-xl border border-accent-line bg-accent-soft px-4 sm:px-5 py-3.5">
            <Icon name="info" className="w-5 h-5 text-accent-ink hidden sm:block" />
            <p className="flex-1 text-[15px] text-ink">
              In-store barcodes scan perfectly on your own tills and stock system. Selling through other retailers needs codes bought from GS1.
            </p>
            <TextButton onClick={() => setModal('gs1')} className="self-start sm:self-auto text-[15px]">Learn more</TextButton>
          </div>
        )}

        {/* Wide screens: table, barcode first. No sideways scrolling: long values are cut short. */}
        <div className="mt-6 hidden md:block rounded-2xl border border-line bg-surface overflow-hidden">
          <table className="w-full table-fixed text-[15px]">
            <colgroup>
              <col style={{ width: '22%' }} />
              {others.map((h) => <col key={h} style={{ width: `${(78 * weights[h]) / totalWeight}%` }} />)}
            </colgroup>
            <thead>
              <tr className="text-left text-[13px] uppercase tracking-wider">
                <th scope="col" className={`px-5 py-4 font-semibold ${generated ? 'bg-accent-soft text-accent-ink' : 'bg-surface-2 text-ink'}`}>
                  <span className="inline-flex items-center gap-2">
                    {columnLabel(barcodeCol)}
                    {generated && <Badge>NEW</Badge>}
                  </span>
                </th>
                {others.map((h) => (
                  <th key={h} scope="col" className={`px-3 py-4 font-medium text-ink-3 truncate ${alignRight(h) ? 'text-right pr-5' : ''}`} title={columnLabel(h)}>
                    {columnLabel(h)}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {shown.map((row, i) => (
                <tr key={i} className="border-t border-line">
                  <td className={`px-5 py-3.5 font-mono font-medium truncate ${generated ? 'bg-accent-soft/60 text-ink' : 'bg-surface-2/60 text-ink'}`}>
                    {groupDigits(row[barcodeCol], config.format)}
                  </td>
                  {others.map((h) => (
                    <td
                      key={h}
                      title={cell(row, h)}
                      className={`px-3 py-3.5 truncate ${alignRight(h) ? 'text-right pr-5 tabular' : ''} ${h === priceCol ? 'font-semibold text-ink' : h === config.skuCol ? 'font-mono text-[14px] text-ink' : 'text-ink'}`}
                    >
                      {cell(row, h)}
                    </td>
                  ))}
                </tr>
              ))}
            </tbody>
          </table>
          {rows.length > PREVIEW_ROWS && (
            <div className="flex items-center justify-between border-t border-line px-5 py-3 text-[15px]">
              <span className="text-ink-2">
                Showing {shown.length} of {rows.length} products
                {showAll && rows.length > MAX_SHOWN && ' (the first 1,000)'}
              </span>
              <TextButton tone="ink" onClick={() => setShowAll((s) => !s)} className="text-ink">{showAll ? 'Show fewer' : 'Show all'}</TextButton>
            </div>
          )}
        </div>

        {/* Phones: one card per product */}
        <div className="mt-5 md:hidden space-y-3">
          {shown.map((row, i) => {
            const rest = others.filter((h) => h !== priceCol && h !== config.nameCol)
            return (
              <div key={i} className="rounded-2xl border border-line bg-surface px-4 py-4">
                <div className="flex items-start justify-between gap-3">
                  <span className="font-mono text-[17px] font-medium text-accent-ink break-all">{groupDigits(row[barcodeCol], config.format)}</span>
                  {priceCol && <span className="font-semibold text-ink tabular">{cell(row, priceCol)}</span>}
                </div>
                {config.nameCol && <p className="mt-1.5 text-[16px] text-ink">{cell(row, config.nameCol)}</p>}
                <p className="mt-1 text-sm text-ink-2 break-words">
                  {rest.map((h) => (h === qtyCol ? `Qty ${cell(row, h)}` : cell(row, h))).filter(Boolean).join(' · ')}
                </p>
              </div>
            )
          })}
          {rows.length > PREVIEW_ROWS && (
            <button
              type="button"
              onClick={() => setShowAll((s) => !s)}
              className="w-full h-14 rounded-2xl border-2 border-dashed border-line-strong text-[15px] font-semibold text-ink-2 hover:text-ink hover:border-accent transition-colors"
            >
              {showAll ? 'Show fewer' : `Show ${Math.min(rows.length, MAX_SHOWN) - PREVIEW_ROWS} more`}
            </button>
          )}
        </div>
      </div>

      <ActionBar
        onBack={onBack}
        extra={generated && (
          <>
            <IconButton label="Download spreadsheet (.xlsx)" icon="download" onClick={onDownloadXlsx} className="sm:hidden h-12 w-12 !border-accent-ink" />
            <span className="hidden sm:contents">
              <Button variant="secondary" size="lg" onClick={onDownloadXlsx}>
                <Icon name="download" className="w-5 h-5" /> Download spreadsheet (.xlsx)
              </Button>
            </span>
          </>
        )}
      >
        <Button variant="primary" size="lg" onClick={onContinue} className="flex-1 sm:flex-none">
          Design labels <Icon name="arrowRight" className="w-5 h-5" strokeWidth={2.25} />
        </Button>
      </ActionBar>

      {modal === 'gs1' && <Gs1Modal format={config.format} onClose={() => setModal(null)} />}
      {modal === 'change' && (
        <BarcodeChangeModal
          config={config}
          headers={headers.filter((h) => h !== 'GENERATED_BARCODE')}
          onClose={() => setModal(null)}
          onApply={(cfg) => { setModal(null); setShowAll(false); onApplyConfig(cfg) }}
        />
      )}
    </>
  )
}
