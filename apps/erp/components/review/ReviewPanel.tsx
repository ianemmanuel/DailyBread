"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { AlertTriangle, ArrowRightLeft, CheckCircle2, Clock, ShieldAlert, TriangleAlert, UserCheck, XCircle } from "lucide-react"
import { Button } from "@/components/ui/button"
import { ApproveDialog } from "@/components/review/ApproveDialog"
import { DecisionDialog } from "@/components/review/DecisionDialog"
import { HandoverDialog } from "@/components/review/HandoverDialog"
import { REVIEW_KINDS, approvalPlan, blockedMessage } from "@/lib/merchants/review"
import type { ReviewCase, ReviewKind, ReviewRequirement } from "@/types/review.types"

export type SendReview = (action: string, body: object | undefined, success: string) => Promise<string | null>

type DialogKind = "approve" | "reject" | "needs-revision" | "reassign" | "escalate" | "flag-risk" | null

interface Props {
  kind          : ReviewKind
  id            : string
  review        : ReviewCase
  requirements  : ReviewRequirement[]
  /** The applicant's country. */
  countryId     : string
  currentAdminId: string
}

const APPROVE_LABEL = { FINAL: "Approve", RECOMMEND: "Recommend approval", SECOND: "Give second approval" } as const

/** The decision panel. Every button comes from the backend's `capabilities`. */
export function ReviewPanel({ kind, id, review, requirements, countryId, currentAdminId }: Props) {
  const router = useRouter()
  const [dialog, setDialog]   = useState<DialogKind>(null)
  const [pending, setPending] = useState(false)
  const can  = review.capabilities
  const mine = review.assignedReviewerId === currentAdminId
  const { blocking } = approvalPlan(review.findings, can.canOverride)

  /** Sends one action; answers the refusal's message, or null once it is done. */
  const send: SendReview = async (action, body, success) => {
    setPending(true)
    try {
      const res  = await fetch(`${REVIEW_KINDS[kind].api}/${id}/${action}`, {
        method: "POST", headers: { "Content-Type": "application/json" }, body: JSON.stringify(body ?? {}),
      })
      const data = await res.json().catch(() => ({}))
      if (!res.ok) return data.errors?.[0]?.message ?? data.message ?? "The action failed."
      toast.success(action === "approve" ? data.message ?? success : success)
      setDialog(null)
      router.refresh()
      return null
    } catch {
      return "Network error. Please try again."
    } finally {
      setPending(false)
    }
  }

  async function click(action: "claim" | "review", success: string) {
    const failed = await send(action, undefined, success)
    if (failed) {
      toast.error("Action failed", { description: failed })
      router.refresh() // somebody else may have moved it
    }
  }

  const nothing = !can.canClaim && !can.canStartReview && !can.canApprove && !can.canReject && !can.canRequestRevision
    && !can.canReassign && !can.canEscalate && !can.canFlagRisk
  const why = can.canClaim ? null : blockedMessage(can.blocked)
  if (nothing && !why) return null

  const row = "w-full justify-start gap-2 rounded-xl"
  return (
    <div className="admin-card space-y-3">
      <h2 className="text-sm font-semibold text-foreground">Decision</h2>

      {why && <p className="rounded-xl border border-border bg-muted/40 px-3.5 py-3 text-xs text-muted-foreground">{why}</p>}
      {review.escalatedByAdminId && (
        <div className="space-y-1 rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-3">
          <p className="text-xs font-medium text-warning">Escalated by {review.escalatedByAdminName ?? "another admin"}</p>
          {review.escalationReason && <p className="text-xs italic text-muted-foreground">&ldquo;{review.escalationReason}&rdquo;</p>}
        </div>
      )}
      {mine && <p className="flex items-center gap-1.5 text-xs text-muted-foreground"><UserCheck className="h-3.5 w-3.5 text-primary" />Assigned to you</p>}

      <div className="flex flex-col gap-2">
        {can.canClaim && (
          <Button type="button" className={row} disabled={pending} onClick={() => click("claim", "Application claimed")}>
            <UserCheck className="h-4 w-4" />Claim application
          </Button>
        )}
        {can.canStartReview && (
          <Button type="button" className={row} disabled={pending} onClick={() => click("review", "Review started")}>
            <Clock className="h-4 w-4" />Start review
          </Button>
        )}
        {can.canApprove && (
          <Button type="button" className={row} disabled={pending || blocking.length > 0} onClick={() => setDialog("approve")}>
            <CheckCircle2 className="h-4 w-4" />{APPROVE_LABEL[can.approvalStep]}
          </Button>
        )}
        {can.canRequestRevision && (
          <Button type="button" variant="warning" className={row} disabled={pending} onClick={() => setDialog("needs-revision")}>
            <AlertTriangle className="h-4 w-4" />Request revision
          </Button>
        )}
        {can.canReject && (
          <Button type="button" variant="destructive" className={row} disabled={pending} onClick={() => setDialog("reject")}>
            <XCircle className="h-4 w-4" />Reject
          </Button>
        )}
        {can.canEscalate && (
          <Button type="button" variant="outline" className={row} disabled={pending} onClick={() => setDialog("escalate")}>
            <TriangleAlert className="h-4 w-4" />Escalate
          </Button>
        )}
        {can.canFlagRisk && !review.riskReasons.includes("REVIEWER_FLAGGED") && (
          <Button type="button" variant="outline" className={row} disabled={pending} onClick={() => setDialog("flag-risk")}>
            <ShieldAlert className="h-4 w-4" />Flag as high risk
          </Button>
        )}
        {can.canReassign && (
          <Button type="button" variant="ghost" size="sm" className={row} disabled={pending} onClick={() => setDialog("reassign")}>
            <ArrowRightLeft className="h-3.5 w-3.5" />{review.assignedReviewerId ? "Reassign" : "Assign"}
          </Button>
        )}
      </div>

      {can.canApprove && blocking.length > 0 && (
        <p className="text-xs text-muted-foreground">Approval is blocked until the points under &ldquo;Before approval&rdquo; are settled.</p>
      )}

      {dialog === "approve" && (
        <ApproveDialog kind={kind} review={review} pending={pending} send={send} onClose={() => setDialog(null)} />
      )}
      {(dialog === "reject" || dialog === "needs-revision") && (
        <DecisionDialog kind={kind} action={dialog} submissionId={review.currentSubmissionId} countryId={countryId} requirements={requirements}
          pending={pending} send={send} onClose={() => setDialog(null)} />
      )}
      {(dialog === "reassign" || dialog === "escalate" || dialog === "flag-risk") && (
        <HandoverDialog kind={kind} id={id} action={dialog} pending={pending} send={send} onClose={() => setDialog(null)} />
      )}
    </div>
  )
}
