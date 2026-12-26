import { useMemo } from 'react'
import { layoutLabel, PT_TO_MM } from '../utils/layoutEngine'
import { renderBarcode } from '../utils/barcodeRender'
import { darkRuns } from '../utils/matrixRender'

/** A 2D code as one path of filled squares, the same rectangles the PDF draws. */
function matrixPath(el) {
  const m = el.module
  return darkRuns(el.dark)
    .map((r) => `M${el.x + r.x * m} ${el.y + r.y * m}h${r.w * m}v${m}h${-r.w * m}z`)
    .join('')
}

/** One label drawn on screen from the same positions the PDF uses. */
export default function LabelSvg({ layout, row, ...svgProps }) {
  const { width, height } = layout.dimensions

  const elements = useMemo(
    () => layoutLabel(layout, row).map((el) => {
      if (el.type === 'barcode') return { ...el, href: renderBarcode(el) }
      if (el.type === 'matrix') return { ...el, d: matrixPath(el) }
      return el
    }),
    [layout, row],
  )

  return (
    <svg viewBox={`0 0 ${width} ${height}`} {...svgProps}>
      <rect width={width} height={height} fill="white" />
      {elements.map((el, i) => el.type === 'text' ? (
        <text
          key={i}
          x={el.x}
          y={el.y}
          fontSize={el.fontSize * PT_TO_MM}
          fontWeight={el.fontWeight}
          fontFamily="Helvetica, Arial, sans-serif"
          textLength={el.width}
          lengthAdjust="spacingAndGlyphs"
          fill="#000"
        >
          {el.text}
        </text>
      ) : el.type === 'matrix' ? (
        <path key={i} d={el.d} fill="#000" shapeRendering="crispEdges" />
      ) : (
        <image key={i} href={el.href} x={el.x} y={el.y} width={el.width} height={el.height} preserveAspectRatio="none" />
      ))}
    </svg>
  )
}
