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
    <div className="flex flex-wrap items-center justify-center gap-x-3 gap-y-2 text-[13px] leading-relaxed text-center text-neutral-600 dark:text-neutral-300">
      <span>
        {off
          ? 'Usage tracking is off in this browser.'
          : 'This site logs which steps get used and rough totals, such as the number of labels. It never sends your file, its name or its contents. No cookies.'}
      </span>
      <button
        onClick={handleToggle}
        className="px-3 py-1 rounded-lg border-2 border-[#FFD700] font-semibold text-[#7A6200] dark:text-[#FFD700] hover:bg-[#FFD700] hover:text-[#2D2D2D] dark:hover:text-[#2D2D2D] transition-all duration-200 active:scale-[0.97]"
      >
        {off ? 'Turn on' : 'Turn off'}
      </button>
    </div>
  )
}
