import { useState } from 'react'
import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { Badge, Button, IconButton, Modal, Select, TextButton } from '../components/ui'
import { BARCODE_TYPES, IN_STORE_PREFIX, barcodeSummary, barcodeTypeLabel, barcodeTypeName as typeName } from '../utils/barcodeUtils'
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

function ChangeModal({ config, headers, onApply, onClose }) {
  const [mode, setMode] = useState(config.mode)
  const [column, setColumn] = useState(config.mode === 'generate' ? config.sourceCol : config.existingCol)
  const [format, setFormat] = useState(config.format)
  const columns = headers.filter((h) => !isImageCol(h)).sort((a, b) => columnLabel(a).localeCompare(columnLabel(b)))
  const types = BARCODE_TYPES.filter((t) => mode === 'existing' || t.canGenerate)
  const safeFormat = types.some((t) => t.id === format) ? format : 'ean13'

  return (
    <Modal
      title="Change barcodes"
      onClose={onClose}
      footer={(
        <>
          <Button variant="secondary" onClick={onClose}>Cancel</Button>
          <Button
            variant="primary"
            onClick={() => onApply(mode === 'generate'
              ? { mode, sourceCol: column, format: safeFormat }
              : { mode, existingCol: column, format: safeFormat })}
          >
            Apply
          </Button>
        </>
      )}
    >
      <fieldset>
        <legend className="mb-3 font-semibold text-ink">Where do the barcodes come from?</legend>
        <div className="grid gap-3">
          {[
            { value: 'generate', title: 'Make new barcodes', detail: 'One unique barcode per row, made from a column such as SKU.' },
            { value: 'existing', title: 'My file already has barcodes', detail: 'Print the numbers that are already in a column.' },
          ].map((o) => (
            <label
              key={o.value}
              className={`flex gap-3 rounded-xl border-2 p-4 cursor-pointer transition-colors ${
                mode === o.value ? 'border-accent bg-accent-soft' : 'border-line hover:border-line-strong hover:bg-surface-2'
              }`}
            >
              <input type="radio" name="barcode-mode" value={o.value} checked={mode === o.value} onChange={() => setMode(o.value)} className="mt-1 h-4 w-4 accent-[#FFD700]" />
              <span>
                <span className="block font-semibold text-ink">{o.title}</span>
                <span className="block text-sm text-ink-2">{o.detail}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      <label htmlFor="barcode-column" className="mt-5 mb-2 block font-semibold text-ink">
        {mode === 'generate' ? 'Make them from this column' : 'Barcode numbers are in this column'}
      </label>
      <Select id="barcode-column" value={column} onChange={setColumn}>
        {columns.map((h) => <option key={h} value={h}>{columnLabel(h)}</option>)}
      </Select>

      <label htmlFor="barcode-format" className="mt-5 mb-2 block font-semibold text-ink">Barcode type</label>
      <Select id="barcode-format" value={safeFormat} onChange={setFormat}>
        {types.map((t) => <option key={t.id} value={t.id}>{barcodeTypeLabel(t)}</option>)}
      </Select>
      <p className="mt-2 text-sm text-ink-2">
        {mode === 'generate' && safeFormat === 'ean13' && 'Uses the in-store prefix "20". No GS1 membership needed.'}
        {mode === 'generate' && safeFormat === 'upca' && 'Uses the in-store prefix "2". 12 digits.'}
        {mode === 'generate' && safeFormat === 'code39' && 'Capital letters and numbers only. Other characters are removed.'}
        {mode === 'generate' && safeFormat === 'code128' && 'Prints your column value exactly as it is.'}
        {mode === 'existing' && 'EAN-8 and ITF-14 can only be printed, not made: those numbers come from GS1.'}
      </p>
    </Modal>
  )
}

export default function BarcodesScreen({
  config, headers, rows, barcodeCol, excludedCount, duplicateCount, code39Stripped,
  pendingIssues, onApplyConfig, onReviewIssues, onDownloadXlsx, onBack, onContinue,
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
          <div className="flex items-center gap-1 self-start lg:self-auto rounded-xl border border-line bg-surface pl-4 pr-1.5 py-1.5">
            <span className="text-[15px] text-ink-2 mr-2 whitespace-nowrap">{barcodeSummary(config.mode, config.format)}</span>
            <Button variant="secondary" size="sm" onClick={() => setModal('change')}>Change</Button>
          </div>
        </div>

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
            <IconButton label="Download spreadsheet (.xlsx)" icon="download" onClick={onDownloadXlsx} className="sm:hidden h-12 w-12" />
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
        <ChangeModal
          config={config}
          headers={headers.filter((h) => h !== 'GENERATED_BARCODE')}
          onClose={() => setModal(null)}
          onApply={(cfg) => { setModal(null); setShowAll(false); onApplyConfig(cfg) }}
        />
      )}
    </>
  )
}
