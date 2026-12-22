import { EVENT_LABELS, formatDay } from "@/lib/applications"
import type { ApplicationTimelineEntry } from "@repo/types/merchant-app"
import { RevisionItems } from "./RevisionNotice"

/** Every step of an application, newest first. */
export function ApplicationTimeline({ timeline }: { timeline: ApplicationTimelineEntry[] }) {
  if (timeline.length === 0) return null
  return (
    <ol className="space-y-4">
      {timeline.toReversed().map((entry, i) => (
        <li key={i} className="border-l-2 border-border pl-4 text-left">
          <div className="flex flex-wrap items-baseline justify-between gap-x-3">
            <p className="text-sm font-medium text-foreground">{EVENT_LABELS[entry.event]}</p>
            <time dateTime={entry.at} className="text-xs text-muted-foreground">{formatDay(entry.at)}</time>
          </div>
          {entry.message && <p className="mt-1 whitespace-pre-line text-sm text-muted-foreground">{entry.message}</p>}
          {entry.items.length > 0 && <div className="mt-1"><RevisionItems items={entry.items} /></div>}
        </li>
      ))}
    </ol>
  )
}
