import { useMemo } from 'react'
import { layoutLabel, PT_TO_MM } from '../utils/layoutEngine'
import { renderBarcode } from '../utils/barcodeRender'

/** One label drawn on screen from the same positions the PDF uses. */
export default function LabelSvg({ layout, row, ...svgProps }) {
  const { width, height } = layout.dimensions

  const elements = useMemo(
    () => layoutLabel(layout, row).map((el) =>
      el.type === 'barcode' ? { ...el, href: renderBarcode(el) } : el),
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
      ) : (
        <image key={i} href={el.href} x={el.x} y={el.y} width={el.width} height={el.height} preserveAspectRatio="none" />
      ))}
    </svg>
  )
}
