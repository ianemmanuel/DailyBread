import { AlertTriangle } from "lucide-react"
import type { ReviewStatus } from "@/lib/queries/menu"

export const needsAttention = (status: ReviewStatus) => status === "FLAGGED" || status === "MANUALLY_REJECTED"

/** A group's or an add-on's verdict, and what it means for customers. */
export function ReviewNote({ review, effect }: {
  review: { reviewStatus: ReviewStatus; rejectionReason: string | null }
  /** What is held back meanwhile: "Items using it stay off the menu". */
  effect: string
}) {
  if (!needsAttention(review.reviewStatus)) return null
  const rejected = review.reviewStatus === "MANUALLY_REJECTED"
  return (
    <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive/5 px-3 py-2 text-xs text-foreground">
      <AlertTriangle className="mt-0.5 size-3.5 shrink-0 text-destructive" />
      <div>
        <p className="font-medium">{rejected ? "Changes needed" : "Under review"}</p>
        <p className="mt-0.5 whitespace-pre-line">
          {rejected ? review.rejectionReason ?? "An admin asked for changes." : "Our checks flagged some of its wording. Someone will look at it shortly."}
        </p>
        <p className="mt-0.5 text-muted-foreground">{effect} until then. Changing the wording checks it again.</p>
      </div>
    </div>
  )
}
