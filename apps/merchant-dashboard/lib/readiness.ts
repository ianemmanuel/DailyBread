import type { MerchantSetupStatus } from "@repo/types/merchant-app"

/*
 * Puts the backend's setup status into merchant-facing requirement rows. Pure
 * presentation: every `met` flag comes straight off the result and nothing is
 * worked out here. The codes live in @repo/types (MerchantSetupItem), the
 * merchant-friendly phrasing lives here.
 */

export interface ReadinessRequirement {
  key  : "payout" | "profile" | "outlet"
  /** Short heading for the requirement. */
  title: string
  /** Shown when the requirement is satisfied. */
  doneLabel: string
  /** Shown, as a call to action, when it isn't. */
  todoLabel: string
  /** One line of context for the setup checklist. */
  description: string
  met  : boolean
  /** An existing merchant-dashboard page that manages / resolves this requirement. */
  href : string
}

/* Only VERIFIED is done; every other state gets a specific call to action so the
 * merchant knows exactly where they stand. It decides whether we can pay them,
 * not whether they may sell. */
const PAYOUT_TODO: Record<MerchantSetupStatus["payoutAccountState"], string> = {
  NONE           : "Add a payout account",
  PENDING        : "Payout account verification pending",
  REQUIRES_REVIEW: "Payout account requires review",
  FAILED         : "Payout account verification failed — fix and try again",
  VERIFIED       : "Payout account verified",
}

/** What being paid needs. Not one of the selling requirements, so never counted with them. */
export function payoutRequirement(status: MerchantSetupStatus): ReadinessRequirement {
  return {
    key      : "payout",
    title    : "Payout account",
    met      : status.hasVerifiedPayoutAccount,
    href     : "/settings/payouts",
    doneLabel: "Payout account verified",
    todoLabel: PAYOUT_TODO[status.payoutAccountState],
    description: "Add a bank, mobile money, or wallet account and get it verified so we can pay you. You can sell while we check it, unless one of your locations says it needs it first.",
  }
}

/** What selling needs of every merchant. */
export function readinessRequirements(status: MerchantSetupStatus): ReadinessRequirement[] {
  const profilePending = status.outstanding.includes("PROFILE_UNDER_REVIEW")

  return [
    {
      key      : "profile",
      title    : "Public profile",
      met      : status.hasProfile && status.isProfileReviewClear,
      href     : "/settings/profile",
      doneLabel: "Public profile complete",
      todoLabel: profilePending ? "Your public profile is under review" : "Complete your public profile",
      description: "How customers see your business — name, story, cuisine and imagery.",
    },
    {
      key      : "outlet",
      title    : "Outlet",
      met      : status.hasActiveOutlet,
      href     : "/outlets",
      doneLabel: "Active outlet ready",
      todoLabel: "Add an outlet and get it activated",
      description: "At least one active outlet where you'll prepare and serve orders. It takes orders as soon as it is active and open.",
    },
  ]
}

/** Presentation-level "X of N complete" of what selling needs — never persisted. */
export function readinessProgress(status: MerchantSetupStatus): { done: number; total: number } {
  const reqs = readinessRequirements(status)
  return { done: reqs.filter((r) => r.met).length, total: reqs.length }
}
