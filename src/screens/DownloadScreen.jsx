import { useState } from 'react'
import ActionBar, { ACTION_BAR_SPACE } from '../components/ActionBar'
import { Icon } from '../components/icons'
import { LabelImage, Pager, Stage, StageProblem } from '../components/LabelStage'
import UsageLimiter from '../components/UsageLimiter'
import { Button, Card, TextButton } from '../components/ui'
import { columnLabel } from '../utils/fieldRoles'
import { fitMessage } from '../utils/fitMessage'

const plural = (n, word) => `${n} ${word}${n === 1 ? '' : 's'}`

function Steps({ items }) {
  return (
    <ol className="grid gap-4 sm:grid-cols-3">
      {items.map((s, i) => (
        <li key={s.title} className="flex gap-3">
          <span className={`flex h-8 w-8 shrink-0 items-center justify-center rounded-full text-sm font-bold ${i === 0 ? 'bg-accent text-on-accent' : 'border-2 border-line-strong text-ink-2'}`}>
            {i + 1}
          </span>
          <span>
            <span className="block font-semibold text-ink">{s.title}</span>
            <span className="block text-sm text-ink-2">{s.detail}</span>
          </span>
        </li>
      ))}
    </ol>
  )
}

export default function DownloadScreen({
  layout, totalLabels, rowCount, rowForLabel, summary, onEdit,
  sheet, sheetCount, labelsAllowed, downloadCount, generating, saved,
  onTestLabel, onDownload, onNewBatch, onBack,
}) {
  const [index, setIndex] = useState(0)
  const current = Math.min(index, Math.max(0, totalLabels - 1))
  const row = rowForLabel(current)
  const problem = fitMessage(layout, columnLabel)
  const blocked = downloadCount === 0 || Boolean(problem)
  const encoded = String(row?.[layout.barcodeCol] ?? '')

  const mainLabel = downloadCount > 0 && downloadCount < totalLabels
    ? `Download first ${plural(downloadCount, 'label')}`
    : `Download PDF · ${plural(totalLabels, 'label')}`

  return (
    <>
      <div className={`mx-auto max-w-6xl px-4 sm:px-6 lg:px-8 pt-6 sm:pt-10 ${ACTION_BAR_SPACE}`}>
        <div className="grid gap-6 lg:gap-8 lg:grid-cols-[1.55fr_1fr] items-start">
          <div className="space-y-5">
            <Stage
              header="Your label, exactly as it will print"
              headerRight={<Pager index={current} count={totalLabels} onChange={setIndex} noun="Label" />}
              bodyClass="min-h-[280px] lg:min-h-[460px]"
              footer={!problem && encoded && (
                <p className="text-sm text-ink-2 text-center break-all">
                  Encodes <span className="font-mono text-ink">{encoded}</span>
                </p>
              )}
            >
              {problem ? <StageProblem>{problem}</StageProblem> : row && <LabelImage layout={layout} row={row} maxWidth={440} maxHeight={360} />}
            </Stage>

            <Card className="p-5">
              <h2 className="mb-4 font-semibold text-ink">{sheet ? 'Before you print the sheets' : 'Before you print the whole roll'}</h2>
              {sheet ? (
                <Steps items={[
                  { title: 'Print at 100%', detail: 'Choose "Actual size", not "Fit to page".' },
                  { title: 'Test on plain paper', detail: 'Hold it against a sticker sheet.' },
                  { title: `Print ${plural(sheetCount, 'sheet')}`, detail: sheet.startAt > 1 ? `Starts at sticker ${sheet.startAt}.` : 'No calibration page.' },
                ]} />
              ) : (
                <Steps items={[
                  { title: 'Print 1 test label', detail: 'Costs one label, not a roll.' },
                  { title: 'Scan it', detail: 'Check your reader picks it up.' },
                  { title: `Print all ${totalLabels}`, detail: 'Includes 1 calibration page.' },
                ]} />
              )}
            </Card>
          </div>

          <Card className="p-5 sm:p-7 lg:sticky lg:top-24 flex flex-col">
            <h1 className="text-[26px] sm:text-3xl font-bold tracking-tight text-ink">Ready to print</h1>
            <p className="mt-1 text-[15px] text-ink-2">
              {totalLabels === rowCount ? `${plural(totalLabels, 'label')}, one per product.` : `${plural(totalLabels, 'label')} from ${plural(rowCount, 'product')}.`}
            </p>

            <dl className="mt-5 divide-y divide-line border-y border-line">
              {summary.map((s) => (
                <div key={s.label} className="flex items-center gap-3 py-3.5">
                  <dt className="w-20 shrink-0 text-sm text-ink-2">{s.label}</dt>
                  <dd className="flex-1 min-w-0 text-[15px] text-ink break-words">{s.value}</dd>
                  <TextButton onClick={() => onEdit(s.step)} className="text-[15px] px-1" aria-label={`Edit ${s.label.toLowerCase()}`}>Edit</TextButton>
                </div>
              ))}
            </dl>

            <div className="mt-5">
              <UsageLimiter jobLabels={totalLabels} remaining={labelsAllowed} />
            </div>

            <div className="mt-5 space-y-3">
              <Button variant="secondary" size="lg" className="w-full" onClick={() => onTestLabel(row)} disabled={blocked || generating}>
                <Icon name="printer" className="w-5 h-5" /> Download 1 test label
              </Button>
              <Button variant="primary" size="lg" className="w-full" onClick={onDownload} disabled={blocked || generating}>
                <Icon name="download" className="w-5 h-5" strokeWidth={2.25} />
                {generating ? 'Making your PDF…' : mainLabel}
              </Button>
              <div className="text-center pt-1">
                <TextButton tone="ink" onClick={onNewBatch} className="underline text-[15px]">Start a new batch</TextButton>
              </div>
            </div>
          </Card>
        </div>
      </div>

      <ActionBar
        onBack={onBack}
        aside={saved && (
          <span className="inline-flex items-center gap-2 text-ink-2">
            <Icon name="check" className="w-4 h-4 text-ok" strokeWidth={2.5} /> Settings saved for your next batch
          </span>
        )}
      >
        {saved && (
          <span className="md:hidden inline-flex items-center gap-2 text-[15px] text-ink-2">
            <Icon name="check" className="w-4 h-4 text-ok" strokeWidth={2.5} /> Settings saved
          </span>
        )}
      </ActionBar>
    </>
  )
}
