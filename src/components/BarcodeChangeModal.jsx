import { useState } from 'react'
import { BARCODE_TYPES, barcodeTypeLabel } from '../utils/barcodeUtils'
import { columnLabel, isImageCol } from '../utils/fieldRoles'
import { Button, Modal, Select } from './ui'

/** Where the barcodes come from (made or already in the file), which column, and which type. */
export default function BarcodeChangeModal({ config, headers, onApply, onClose }) {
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
