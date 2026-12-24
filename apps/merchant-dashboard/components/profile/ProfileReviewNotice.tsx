"use client"

import { Clock, ShieldAlert } from "lucide-react"
import { useMerchantProfile } from "@/lib/queries/profile"

/** What our review of the public profile means for the merchant; nothing when it is clear. */
export function ProfileReviewNotice() {
  const { data: profile } = useMerchantProfile()

  if (profile?.reviewStatus === "MANUALLY_REJECTED") {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-destructive/30 bg-destructive-bg p-3 text-sm text-destructive">
        <ShieldAlert className="mt-0.5 size-4 shrink-0" />
        <span>
          Your profile was sent back for changes{profile.rejectionReason ? `: ${profile.rejectionReason}` : ""}. Your
          locations can&apos;t take orders until it passes. Edit it below and save to send it in again.
        </span>
      </div>
    )
  }
  if (profile?.reviewStatus === "FLAGGED") {
    return (
      <div className="flex items-start gap-2 rounded-lg border border-warning/30 bg-warning-bg p-3 text-sm text-foreground">
        <Clock className="mt-0.5 size-4 shrink-0 text-warning" />
        <span>Our team is reviewing your profile. Your locations can&apos;t take orders until it passes.</span>
      </div>
    )
  }
  return null
}
