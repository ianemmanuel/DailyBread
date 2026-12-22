import { REVIEW_KINDS, changedFields } from "@/lib/merchants/review"
import type { ReviewAssignment, ReviewCase, ReviewDecision, ReviewKind, ReviewSubmission } from "@/types/review.types"

const DECISION: Record<ReviewDecision["kind"], { label: string; cls: string }> = {
  APPROVED            : { label: "Approved",             cls: "badge-success" },
  REJECTED            : { label: "Rejected",             cls: "badge-danger" },
  REVISION_REQUESTED  : { label: "Revision requested",   cls: "badge-warning" },
  APPROVAL_RECOMMENDED: { label: "Approval recommended", cls: "badge-info" },
}

const ASSIGNMENT: Record<string, (a: ReviewAssignment) => string> = {
  CLAIMED    : (a) => `${a.toName ?? "An admin"} claimed it`,
  REASSIGNED : (a) => `${a.byName ?? "An admin"} assigned it to ${a.toName ?? "another admin"}`,
  ESCALATED  : (a) => `${a.byName ?? "An admin"} escalated it${a.toName ? ` to ${a.toName}` : ""}`,
  RECOMMENDED: () => "Handed over for a second approval",
  MIGRATED   : (a) => `${a.toName ?? "An admin"} held it in the earlier system`,
}

const at = (iso: string) =>
  new Date(iso).toLocaleString("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }) + " UTC"

type Entry = { at: string; order: number } & (
  | { type: "submission"; s: ReviewSubmission; previous?: ReviewSubmission }
  | { type: "decision"; d: ReviewDecision }
  | { type: "assignment"; a: ReviewAssignment }
)

/** Everything that happened to the case, newest first. Submissions and decisions are never edited. */
export function ReviewHistory({ kind, review }: { kind: ReviewKind; review: ReviewCase }) {
  const labels = REVIEW_KINDS[kind].fields
  const entries: Entry[] = [
    ...review.submissions.map((s, i) => ({ type: "submission" as const, at: s.submittedAt, order: 0, s, previous: review.submissions[i - 1] })),
    ...review.assignments.map((a) => ({ type: "assignment" as const, at: a.createdAt, order: 1, a })),
    ...review.decisions.map((d) => ({ type: "decision" as const, at: d.decidedAt, order: 2, d })),
  ].sort((x, y) => y.at.localeCompare(x.at) || y.order - x.order)

  if (entries.length === 0) return null
  return (
    <section className="admin-card space-y-4">
      <h2 className="text-sm font-semibold text-foreground">History</h2>
      <ol className="space-y-4 border-l border-border pl-4">
        {entries.map((e, i) => (
          <li key={i} className="space-y-1.5">
            <p className="text-xs text-muted-foreground">{at(e.at)}</p>
            {e.type === "submission" && <Submission s={e.s} previous={e.previous} labels={labels} />}
            {e.type === "assignment" && (
              <>
                <p className="text-sm text-foreground">{(ASSIGNMENT[e.a.action] ?? (() => e.a.action))(e.a)}</p>
                {e.a.reason && <p className="text-xs italic text-muted-foreground">&ldquo;{e.a.reason}&rdquo;</p>}
              </>
            )}
            {e.type === "decision" && <Decision d={e.d} labels={labels} />}
          </li>
        ))}
      </ol>
    </section>
  )
}

function Submission({ s, previous, labels }: { s: ReviewSubmission; previous?: ReviewSubmission; labels: Record<string, string> }) {
  const changed = previous ? changedFields(previous.snapshot, s.snapshot) : []
  const rows = Object.entries(s.snapshot).filter(([, v]) => v !== null && v !== "")
  return (
    <>
      <p className="text-sm font-medium text-foreground">Submission {s.round}</p>
      {s.migrated && <p className="text-xs text-muted-foreground">Recorded from the earlier system; details are as they stood at the move.</p>}
      {changed.length > 0 && <p className="text-xs text-muted-foreground">Changed: {changed.map((k) => labels[k] ?? k).join(", ")}</p>}
      <details className="text-xs">
        <summary className="cursor-pointer text-primary">What was submitted</summary>
        <dl className="mt-2 grid gap-x-4 gap-y-1 rounded-xl bg-muted/30 p-3 sm:grid-cols-2">
          {rows.map(([k, v]) => (
            <div key={k} className="min-w-0"><dt className="text-muted-foreground">{labels[k] ?? k}</dt><dd className="break-words text-foreground">{String(v)}</dd></div>
          ))}
          {s.documents.map((d) => (
            <div key={d.documentTypeId} className="min-w-0"><dt className="text-muted-foreground">{d.name}</dt><dd className="break-words text-foreground">{d.documentName ?? "Uploaded"} (v{d.version})</dd></div>
          ))}
        </dl>
      </details>
    </>
  )
}

function Decision({ d, labels }: { d: ReviewDecision; labels: Record<string, string> }) {
  return (
    <>
      <p className="flex flex-wrap items-center gap-2 text-sm text-foreground">
        <span className={DECISION[d.kind].cls}>{DECISION[d.kind].label}</span>
        {d.decidedByName && <span>by {d.decidedByName}</span>}
        {d.firstApproverName && <span className="text-xs text-muted-foreground">after {d.firstApproverName}&apos;s recommendation</span>}
      </p>
      {d.message && <p className="text-sm text-foreground">{d.message}</p>}
      {d.items.length > 0 && (
        <ul className="list-disc space-y-0.5 pl-4 text-sm text-foreground">
          {d.items.map((i, n) => {
            const about = i.documentTypeName ?? (i.field ? labels[i.field] ?? i.field : null)
            return <li key={n}>{about && <span className="font-medium">{about}: </span>}{i.message}</li>
          })}
        </ul>
      )}
      {d.overrides.map((o) => (
        <p key={o.code} className="text-xs text-warning">Approved without: {o.detail}. &ldquo;{o.justification}&rdquo;</p>
      ))}
      {d.internalNote && <p className="text-xs text-muted-foreground">Internal note: {d.internalNote}</p>}
    </>
  )
}
