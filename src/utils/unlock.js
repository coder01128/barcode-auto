/* Unlock link: opening the app with ?unlock=CODE gives this browser unlimited labels.

   main.jsx must import this file before anything else. The code is taken out of
   the address bar as soon as this file loads, before analytics.js starts, so it
   never reaches PostHog.

   This repo is public: only the SHA-256 hash of the code belongs here. */

const CODE_HASH = '776a1784db2e1b5344b21acc6636a8b7045461fe7809dbf778296192096d26e6'
const STORAGE_KEY = 'barcodeAuto_unlocked'

function takeCodeFromAddress() {
  const url = new URL(window.location.href)
  if (!url.searchParams.has('unlock')) return ''
  const code = url.searchParams.get('unlock').trim()
  url.searchParams.delete('unlock')
  window.history.replaceState(window.history.state, '', url)
  return code
}

async function sha256(text) {
  const bytes = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(text))
  return [...new Uint8Array(bytes)].map((b) => b.toString(16).padStart(2, '0')).join('')
}

async function checkCode(code) {
  if (!code) return
  try {
    if (await sha256(code) === CODE_HASH) localStorage.setItem(STORAGE_KEY, '1')
  } catch { /* storage or crypto unavailable: stay on the free tier */ }
}

/** Settles once any code in the address has been checked. Never rejects. */
export const unlockChecked = checkCode(takeCodeFromAddress())

export function isUnlocked() {
  try { return localStorage.getItem(STORAGE_KEY) === '1' } catch { return false }
}
