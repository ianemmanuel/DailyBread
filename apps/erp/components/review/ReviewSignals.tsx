import Link from "next/link"
import { AlertTriangle, ShieldAlert } from "lucide-react"
import { RISK_LABEL, matchedOn } from "@/lib/merchants/review"
import type { ReviewCase, ReviewMatch } from "@/types/review.types"

/** Risk, what it matched, and what stands before an approval now. */
export function ReviewSignals({ review, matches }: { review: ReviewCase; matches: ReviewMatch[] }) {
  // A closed case shows what its last submission matched; an open one, what matches now.
  const shown = matches.length ? matches : review.submissions.at(-1)?.riskMatches ?? []
  return (
    <>
      {review.riskLevel === "HIGH" && (
        <section className="space-y-2 rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-destructive"><ShieldAlert className="h-4 w-4" />High risk</p>
          <p className="text-xs text-muted-foreground">
            A signal to look closer, not a reason to reject. Two different people must approve it
            {review.awaitingSecondApproval ? "; it now waits for the second." : "."}
          </p>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-foreground">
            {review.riskReasons.map((r) => <li key={r}>{RISK_LABEL[r] ?? r}</li>)}
          </ul>
          {review.riskNote && <p className="text-xs italic text-muted-foreground">&ldquo;{review.riskNote}&rdquo;</p>}
          {shown.length > 0 && (
            <ul className="space-y-1 border-t border-destructive/20 pt-2 text-sm">
              {shown.map((m, i) => (
                <li key={m.id || i} className="text-foreground">
                  {m.hidden
                    ? <span>A record in another country</span>
                    : <Link className="font-medium hover:underline" href={`/merchants/${m.kind === "REJECTED_APPLICATION" ? "applications" : "accounts"}/${m.id}`}>{m.name}</Link>}
                  <span className="text-muted-foreground"> · {RISK_LABEL[m.kind]?.replace("Shares details with a ", "") ?? m.kind} · same {matchedOn(m)}</span>
                  {m.banOverturned && <span className="ml-1.5 badge-info">Ban overturned on appeal</span>}
                </li>
              ))}
            </ul>
          )}
        </section>
      )}
      {review.findings.length > 0 && (
        <section className="space-y-2 rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <p className="flex items-center gap-2 text-sm font-semibold text-warning"><AlertTriangle className="h-4 w-4" />Before approval</p>
          <ul className="list-disc space-y-0.5 pl-4 text-sm text-foreground">
            {review.findings.map((f) => (
              <li key={f.code}>{f.message}{f.overridable && <span className="text-xs text-muted-foreground"> (can be overridden with a justification)</span>}</li>
            ))}
          </ul>
        </section>
      )}
    </>
  )
}
