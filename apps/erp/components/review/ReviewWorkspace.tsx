import type { ReactNode } from "react"
import { ApplicationDocuments } from "@/components/review/ApplicationDocuments"
import { RequirementSets } from "@/components/review/RequirementSets"
import { ReviewHistory } from "@/components/review/ReviewHistory"
import { ReviewPanel } from "@/components/review/ReviewPanel"
import { ReviewSignals } from "@/components/review/ReviewSignals"
import { MerchantApplicationStatusBadge } from "@/components/merchants/MerchantApplicationStatusBadge"
import { formatDuration } from "@/lib/merchants/review"
import type { ApplicationRequirementSets } from "@repo/types/admin-app"
import type { ReviewKind, ReviewedRecord } from "@/types/review.types"

interface Props {
  kind          : ReviewKind
  id            : string
  status        : string
  record        : ReviewedRecord
  countryId     : string
  /** Label and value pairs for the summary card. */
  summary       : [string, ReactNode][]
  /** The viewer reviews this kind of application, its documents included. */
  canUseDocuments: boolean
  /** The viewer may read documents and their history as such. */
  canReadDocuments: boolean
  requirementSets: ApplicationRequirementSets | null
  /** The viewer holds the permission to re-evaluate requirements. */
  mayReevaluate  : boolean
  currentAdminId: string
  children      : ReactNode
}

const OPEN = ["SUBMITTED", "UNDER_REVIEW", "NEEDS_REVISION"]
const WAITING = { REVIEWER: "Us", APPLICANT: "The applicant", NONE: "Nobody" } as const

/** One application under review: details, documents, signals, history and the decision panel. */
export function ReviewWorkspace({ kind, id, status, record, countryId, summary, canUseDocuments, canReadDocuments, requirementSets, mayReevaluate, currentAdminId, children }: Props) {
  const { review } = record
  const c = review.clocks
  const rows: [string, ReactNode][] = [
    ["Status", <MerchantApplicationStatusBadge key="s" status={status} />],
    ...summary,
    ["Reviewer", !review.assignedReviewerId ? "Unassigned" : review.assignedReviewerId === currentAdminId ? "You" : review.assignedReviewerName ?? "Another reviewer"],
  ]
  // Measured times, never targets: none has been set.
  const clocks: [string, ReactNode][] = [
    ["Waiting on", WAITING[c.waitingOn]],
    ["In the queue", formatDuration(c.queueSeconds)],
    ["With a reviewer", formatDuration(c.reviewSeconds)],
    ["With the applicant", formatDuration(c.applicantSeconds)],
    ["Total", formatDuration(c.totalSeconds)],
  ]

  return (
    <div className="grid gap-4 lg:grid-cols-3">
      <div className="min-w-0 space-y-4 lg:col-span-2">
        <ReviewSignals review={review} matches={record.matches} />
        {children}
        {record.documents.length > 0 && (
          <ApplicationDocuments kind={kind} docs={record.documents} canReadDocuments={canReadDocuments} approved={status === "APPROVED"}
            // Document decisions belong to the reviewer who holds the case under review.
            canDecide={canUseDocuments && review.capabilities.canRequestRevision} />
        )}
        <RequirementSets kind={kind} id={id} sets={requirementSets} canReevaluate={mayReevaluate && OPEN.includes(status)} />
        <ReviewHistory kind={kind} review={review} />
      </div>
      <div className="lg:col-span-1">
        <div className="sticky top-24 space-y-4">
          <SummaryCard title="Summary" rows={rows} />
          <ReviewPanel kind={kind} id={id} review={review} requirements={record.requirements} countryId={countryId} currentAdminId={currentAdminId} />
          {c.waitingSince !== null || c.totalSeconds > 0 ? <SummaryCard title="Time spent" rows={clocks} /> : null}
        </div>
      </div>
    </div>
  )
}

function SummaryCard({ title, rows }: { title: string; rows: [string, ReactNode][] }) {
  return (
    <div className="admin-card space-y-3">
      <h2 className="text-sm font-semibold text-foreground">{title}</h2>
      <dl className="space-y-2.5 text-sm">
        {rows.map(([label, value]) => (
          <div key={label} className="flex items-center justify-between gap-3">
            <dt className="text-muted-foreground">{label}</dt>
            <dd className="text-right font-medium text-foreground">{value}</dd>
          </div>
        ))}
      </dl>
    </div>
  )
}
