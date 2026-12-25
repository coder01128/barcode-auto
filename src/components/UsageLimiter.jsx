import { FREE_LIMIT } from '../utils/usageLimiter'

const labels = (n) => `${n} label${n === 1 ? '' : 's'}`

/** Shown when a job is bigger than the free labels left. */
export default function UsageLimiter({ jobLabels, remaining }) {
  if (jobLabels <= remaining) return null

  return (
    <div role="alert" className="rounded-lg border-2 border-[#FFD700] bg-[#FFD700]/10 p-4 text-sm text-neutral-800 dark:text-neutral-100">
      {remaining === 0 ? (
        <>
          <p className="text-base font-bold">You have no free labels left</p>
          <p>You have used all {FREE_LIMIT} free labels in this browser, so PDF downloads are blocked.</p>
        </>
      ) : (
        <>
          <p className="text-base font-bold">
            This job has {labels(jobLabels)}. You have {remaining} free label{remaining === 1 ? '' : 's'} left.
          </p>
          <p>You can download the first {labels(remaining)}, in spreadsheet order.</p>
        </>
      )}
    </div>
  )
}
