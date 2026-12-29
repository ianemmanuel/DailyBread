import type { History, HistoryEvent, HistorySubject, MenuCurrency } from "@/types"
import { actionText, actorText, changeLines, timeText } from "./history-words"

/** What happened to one thing, the latest first. */
export function HistoryEvents({ history: { events, subject, currency } }: { history: History }) {
  return (
    <ol className="space-y-3">
      {events.map((e) => <li key={e.id}><Event event={e} subject={subject} currency={currency} /></li>)}
    </ol>
  )
}

function Event({ event: e, subject, currency }: { event: HistoryEvent; subject: HistorySubject; currency: MenuCurrency }) {
  const lines  = changeLines(e.changes, currency)
  const shared = e.about.id !== subject.id && e.about.name && e.about.name !== subject.name
  const why    = e.reason
  return (
    <article className="admin-card space-y-2">
      <div className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <h3 className="text-sm font-medium text-foreground">
          {actionText(e.action)}{shared && <>: {e.about.name}</>}
        </h3>
        <time dateTime={e.createdAt} className="text-xs text-muted-foreground">{timeText(e.createdAt)}</time>
      </div>
      <p className="text-xs text-muted-foreground">
        {actorText(e)}{e.outlet && e.outlet.id !== subject.outlet?.id && <> · at {e.outlet.name}</>}
      </p>
      {lines.length > 0 && (
        <dl className="space-y-1.5 border-t border-border/60 pt-2 text-sm">
          {lines.map((l) => (
            <div key={l.field} className="grid gap-x-3 sm:grid-cols-[10rem_minmax(0,1fr)]">
              <dt className="text-xs text-muted-foreground sm:pt-0.5">{l.field}</dt>
              <dd className="min-w-0 break-words text-foreground">
                {l.before !== null && <span className="text-muted-foreground">{l.before}</span>}
                {l.before !== null && l.after !== null && <span aria-label="became" className="px-1.5 text-muted-foreground">→</span>}
                {l.after}
              </dd>
            </div>
          ))}
        </dl>
      )}
      {(why.label || why.merchantMessage || why.legacyText || why.internalNote) && (
        <div className="space-y-1 border-t border-border/60 pt-2 text-sm text-foreground">
          {why.label && <p>Reason: {why.label}</p>}
          {(why.merchantMessage ?? why.legacyText) && <p>The merchant was told: {why.merchantMessage ?? why.legacyText}</p>}
          {why.internalNote && <p>Internal note: {why.internalNote}</p>}
        </div>
      )}
    </article>
  )
}
