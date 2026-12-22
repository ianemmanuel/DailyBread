import { AlertTriangle } from "lucide-react"
import { latest, revisionSubject } from "@/lib/applications"
import type { ApplicationTimelineEntry } from "@repo/types/merchant-app"

/** What the reviewer asked for, item by item. */
export function RevisionNotice({ timeline, fallback }: { timeline: ApplicationTimelineEntry[]; fallback?: string | null }) {
  const request = latest(timeline, "REVISION_REQUESTED")
  const message = request?.message ?? fallback

  return (
    <div className="flex gap-3 rounded-xl border border-warning/30 bg-warning-bg p-4">
      <AlertTriangle className="mt-0.5 size-5 shrink-0 text-warning" />
      <div className="min-w-0 space-y-2">
        <p className="text-sm font-semibold text-foreground">We need a few changes</p>
        {message && <p className="whitespace-pre-line text-sm text-foreground/90">{message}</p>}
        {request && request.items.length > 0 && <RevisionItems items={request.items} />}
        <p className="text-xs text-muted-foreground">Make the changes, then submit again to continue the review.</p>
      </div>
    </div>
  )
}

export function RevisionItems({ items }: { items: ApplicationTimelineEntry["items"] }) {
  return (
    <ul className="list-disc space-y-1 pl-4 text-sm text-foreground/90">
      {items.map((item, i) => {
        const subject = revisionSubject(item)
        return <li key={i}>{subject && <span className="font-medium">{subject}: </span>}{item.message}</li>
      })}
    </ul>
  )
}
