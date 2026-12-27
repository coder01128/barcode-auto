import { useState } from 'react'
import { isTrackingOff, setTrackingOff, trackingAvailable } from '../utils/analytics'

export default function TrackingNotice() {
  const [off, setOff] = useState(isTrackingOff)

  if (!trackingAvailable) return null

  function handleToggle() {
    setTrackingOff(!off)
    setOff(!off)
  }

  return (
    <p className="text-[13px] sm:text-sm leading-relaxed text-center text-ink-2">
      {off
        ? 'Step counting is off in this browser. '
        : 'Anonymous step counts only, never your file, its name or its contents. No cookies. '}
      <button
        type="button"
        onClick={handleToggle}
        className="ml-1 font-semibold text-ink underline underline-offset-4 decoration-line-strong hover:decoration-accent hover:text-accent-ink transition-colors rounded"
      >
        {off ? 'Turn on' : 'Turn off'}
      </button>
    </p>
  )
}
