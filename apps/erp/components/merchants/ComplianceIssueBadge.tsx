import type { ComplianceIssueItem } from "@/types"

const BADGE: Record<ComplianceIssueItem["issueStatus"], [string, string]> = {
  WAIVED       : ["badge-info",    "Waived"],
  MISSING      : ["badge-danger",  "Missing"],
  EXPIRED      : ["badge-danger",  "Expired"],
  EXPIRING_SOON: ["badge-warning", "Expiring soon"],
  INVALIDATED  : ["badge-danger",  "No longer accepted"],
}

/** Where a compliance issue stands, with what softens it for now. */
export function ComplianceIssueBadge({ issue }: { issue: ComplianceIssueItem }) {
  const [cls, label] = BADGE[issue.issueStatus] ?? ["badge-neutral", issue.issueStatus]
  return (
    <span className="inline-flex flex-wrap items-center gap-1">
      <span className={cls}>{label}</span>
      {issue.inGracePeriod && <span className="badge-warning">Grace period</span>}
      {issue.replacementPending && <span className="badge-neutral">New one in review</span>}
      {issue.blocking && issue.issueStatus !== "WAIVED" && <span className="badge-danger">In effect</span>}
    </span>
  )
}
