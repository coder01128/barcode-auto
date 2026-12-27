// Label roll sizes. Widths are across the roll, heights along it, in mm.

export const ROLL_PRESETS = [
  { w: 40, h: 30, gap: 3, use: 'Shelf and retail' },
  { w: 50, h: 25, gap: 3, use: 'Small items' },
  { w: 50, h: 30, gap: 3, use: 'Clothing tags' },
  { w: 60, h: 40, gap: 5, use: 'Boxes and bins' },
  { w: 100, h: 150, gap: 5, use: 'Shipping, 4 × 6 in' },
  { w: 100, h: 70, gap: 5, use: 'Shipping, small' },
]

export const DEFAULT_ROLL = { width: 40, height: 30, gap: 3 }

/** Width, height and gap problems, in words, or null. */
export function rollProblem({ width, height, gap }) {
  if (!(width >= 10 && width <= 300)) return 'Width must be between 10 and 300 mm.'
  if (!(height >= 10 && height <= 300)) return 'Height must be between 10 and 300 mm.'
  if (!(gap >= 0 && gap <= 20)) return 'Gap must be between 0 and 20 mm.'
  return null
}
