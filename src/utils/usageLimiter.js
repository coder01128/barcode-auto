const STORAGE_KEY = 'barcodeauto_usage'

/** Free labels per browser, in total. Never resets. */
export const FREE_LIMIT = 50

function usedLabels() {
  try {
    const count = Number(JSON.parse(localStorage.getItem(STORAGE_KEY))?.count)
    return Number.isFinite(count) && count > 0 ? Math.floor(count) : 0
  } catch {
    return 0
  }
}

export function remainingLabels() {
  return Math.max(0, FREE_LIMIT - usedLabels())
}

/** Call only once a PDF exists. */
export function recordLabels(count) {
  localStorage.setItem(STORAGE_KEY, JSON.stringify({ count: usedLabels() + count }))
}
