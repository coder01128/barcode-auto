import LabelSvg from './LabelSvg'

export default function LabelPreview({ layout, rows, minWidth, title = 'Label preview' }) {
  if (!layout?.fits || !rows?.length) return null

  const { width, height } = layout.dimensions
  const baseScale = Math.min(500 / width, 400 / height, 6)
  // minWidth lets the verify-one step render big enough to actually test-scan
  const scale = minWidth ? Math.max(baseScale, minWidth / width) : baseScale

  return (
    <div className="bg-white dark:bg-neutral-800 rounded-lg shadow-sm border border-neutral-200 dark:border-neutral-700 p-4 min-w-[400px]">
      <h3 className="font-semibold mb-2 dark:text-[#E8E8E8]">{title}</h3>
      <LabelSvg layout={layout} row={rows[0]} width={width * scale} height={height * scale} className="border mx-auto bg-white" />
    </div>
  )
}
