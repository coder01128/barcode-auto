import { useState } from 'react'
import { LogoMark } from './icons'

const SPLASH_KEY = 'barcodeAuto_splashDismissed'

export default function SplashModal({ onDismiss }) {
  const [dontShow, setDontShow] = useState(false)

  function handleOK() {
    if (dontShow) localStorage.setItem(SPLASH_KEY, 'true')
    onDismiss()
  }

  return (
    <div className="fixed inset-0 z-50 flex items-center justify-center p-4 bg-black/75 backdrop-blur-sm">
      <div role="dialog" aria-modal="true" aria-labelledby="splash-title" className="w-full max-w-md rounded-2xl border border-line bg-surface p-7 sm:p-8 text-center shadow-card">
        <LogoMark className="w-14 h-14 mx-auto mb-5" />
        <h2 id="splash-title" className="text-2xl font-extrabold text-ink mb-3">Welcome to BarcodeAuto</h2>
        <p className="text-ink-2 text-[15px] leading-relaxed">
          Turn any stock spreadsheet into print-ready barcode labels in under 60 seconds.
          <br />No signup. Your spreadsheet stays on your computer.
        </p>

        <label className="mt-6 mb-5 flex items-center justify-center gap-2.5 text-[15px] text-ink-2 cursor-pointer select-none hover:text-ink">
          <input
            type="checkbox"
            checked={dontShow}
            onChange={(e) => setDontShow(e.target.checked)}
            className="h-5 w-5 rounded accent-[#FFD700]"
          />
          Don&apos;t show again
        </label>

        <button
          type="button"
          onClick={handleOK}
          autoFocus
          className="w-full h-12 rounded-xl bg-accent text-on-accent font-bold text-base hover:bg-accent-hover hover:shadow-[0_0_0_4px_rgba(255,215,0,0.18)] transition-all duration-150 active:scale-[0.98]"
        >
          OK, let&apos;s go →
        </button>
      </div>
    </div>
  )
}
