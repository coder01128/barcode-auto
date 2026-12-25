/* Usage tracking for BarcodeAuto (PostHog, EU region).

   Only the steps listed in ALLOWED are sent, and only with the details listed
   there. Anything else is dropped before it leaves the browser. Never add file
   names, column names, barcode values or spreadsheet contents to this list.
   There is no screen recording, because the screen shows the spreadsheet.

   ?ref=name      labels the visit, e.g. which job application the link was in
   ?notrack=on    switches tracking off in this browser (?notrack=off to undo) */

const APP = 'barcode-auto'
const LIVE_HOST = 'barcode-auto.vercel.app'
const TOKEN = 'phc_nKR6YxCiwo6G5Zm9WhxSK7VijbMQgs6AfjgnM6xXUKL8' // public project token, safe in page code
const OFF_KEY = 'barcodeAuto_trackingOff'

const ALLOWED = {
  path_chosen: ['path'],
  sample_loaded: ['path'],
  file_loaded: ['path', 'file_type', 'rows', 'columns'],
  file_rejected: ['path', 'file_type', 'reason'],
  barcodes_generated: ['format', 'rows', 'duplicates_found'],
  barcode_sheet_downloaded: [],
  columns_chosen: ['format', 'columns'],
  barcode_check: ['format', 'result'],
  barcode_problems_resolved: ['rows_excluded', 'rows_fixed'],
  label_size_chosen: ['width_mm', 'height_mm'],
  layout_chosen: [],
  label_verified: [],
  pdf_downloaded: ['labels', 'format'],
  pdf_failed: [],
}

// Page views keep their own fixed set of events
const ALLOWED_EVENTS = new Set([...Object.keys(ALLOWED), '$pageview', '$pageleave'])

/* Counts are sent as a range, so they describe the size of a job and not the stock list. */
export function countRange(n) {
  if (n <= 0) return '0'
  if (n <= 10) return '1-10'
  if (n <= 50) return '11-50'
  if (n <= 250) return '51-250'
  if (n <= 1000) return '251-1000'
  return 'over 1000'
}

/* Reads the extension only. The file name itself is never passed on. */
export function fileType(file) {
  const ext = String(file?.name ?? '').split('.').pop().toLowerCase()
  return ['csv', 'xls', 'xlsx'].includes(ext) ? ext : 'other'
}

// Storage can be unavailable (private mode, blocked in an iframe), so never let it throw
function readOff() {
  try { return localStorage.getItem(OFF_KEY) === '1' } catch { return false }
}
function writeOff(value) {
  try {
    if (value) localStorage.setItem(OFF_KEY, '1')
    else localStorage.removeItem(OFF_KEY)
  } catch { /* storage unavailable */ }
}

const params = new URLSearchParams(window.location.search)
if (params.get('notrack') === 'on') writeOff(true)
if (params.get('notrack') === 'off') writeOff(false)

// No tracking on localhost, preview deployments or copies hosted elsewhere
export const trackingAvailable = window.location.hostname === LIVE_HOST

let off = params.get('notrack') === 'on' || readOff()
let started = false
let ready = false
let queue = [] // steps taken before PostHog has finished loading

function init() {
  const ref = (params.get('ref') || '').toLowerCase().replace(/[^a-z0-9-]/g, '').slice(0, 40)

  window.posthog.init(TOKEN, {
    api_host: 'https://eu.i.posthog.com',
    ui_host: 'https://eu.posthog.com',
    defaults: '2026-01-30',
    persistence: 'memory', // no cookies and nothing stored on the visitor's device
    capture_pageview: false, // sent by hand in "loaded", after the labels are set
    // Everything below could pick up spreadsheet contents from the screen, so it stays off
    autocapture: false,
    capture_dead_clicks: false,
    capture_exceptions: false,
    capture_heatmaps: false,
    capture_performance: false,
    disable_session_recording: true,
    disable_surveys: true,
    before_send: (event) => (!off && event && ALLOWED_EVENTS.has(event.event) ? event : null),
    loaded: (posthog) => {
      posthog.register({
        app: APP,
        ref: ref || 'none',
        opened_in: window.self === window.top ? 'own tab' : 'portfolio overlay',
      })
      posthog.capture('$pageview')
      ready = true
      queue.forEach(([name, details, timestamp]) => posthog.capture(name, details, { timestamp }))
      queue = []
    },
  })
}

function start() {
  if (started || !trackingAvailable) return
  started = true
  const script = document.createElement('script')
  script.src = 'https://eu-assets.i.posthog.com/static/array.js'
  script.async = true
  script.crossOrigin = 'anonymous'
  script.onload = init
  script.onerror = () => { queue = [] } // ad blocker or offline: the app works as normal
  document.head.appendChild(script)
}

export function track(name, details = {}) {
  if (off || !trackingAvailable || !ALLOWED[name]) return
  const safe = {}
  ALLOWED[name].forEach((key) => { if (details[key] !== undefined) safe[key] = details[key] })
  if (ready) window.posthog.capture(name, safe)
  else queue.push([name, safe, new Date()])
}

export function isTrackingOff() {
  return off
}

export function setTrackingOff(value) {
  off = value
  writeOff(value)
  if (off) queue = []
  else start()
}

if (!off) start()
