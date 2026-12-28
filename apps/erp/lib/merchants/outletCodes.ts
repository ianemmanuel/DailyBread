import type {
  GeographyReasonCode, OutletMealPlanBlocker, OutletReadinessCode, OutletTrading,
} from "@repo/types/admin-app"
import { REASON_LABELS } from "@/components/geography/check/check"

/*
 * What the server's outlet codes say, for admins. The server decides whether an
 * outlet may trade, activate or offer meal plans and why not; this only words
 * its reasons.
 */

const LABELS: Record<Exclude<OutletReadinessCode | OutletMealPlanBlocker, GeographyReasonCode>, string> = {
  MERCHANT_NOT_ACTIVE        : "The merchant's account is not active",
  PROFILE_MISSING            : "The merchant has no public profile",
  PROFILE_UNDER_REVIEW       : "The merchant's public profile is flagged or sent back",
  OUTLET_PENDING_ACTIVATION  : "Not activated yet",
  OUTLET_SUSPENDED           : "Suspended by DailyBread",
  OUTLET_SUSPENDED_COMPLIANCE: "Suspended over a document requirement",
  OUTLET_DECOMMISSIONED      : "Decommissioned",
  REVIEW_REJECTED            : "Its details were sent back to the merchant",
  OUTLET_UNDER_REVIEW        : "Its details are flagged for review",
  PENDING_DOCUMENTS          : "A required document is missing or not approved",
  NOTHING_TO_SELL            : "No dish on sale here",
  SCHEDULE_MISSING           : "No opening hours set",
  PAYOUT_ACCOUNT_UNVERIFIED  : "The merchant has no verified payout account",
  SUSPENSION_OPEN            : "A suspension is still open",
  MANUAL_ACTIVATION          : "Its country's policy asks an admin to activate it",
  NOT_CLEARED_TO_SERVE       : "The outlet itself is not in order yet",
  INSPECTION_REQUIRED        : "No premises inspection on record",
  INSPECTION_SCHEDULED       : "A premises inspection is scheduled but not done",
  INSPECTION_IN_PROGRESS     : "A premises inspection is underway",
  INSPECTION_FAILED          : "The most recent premises inspection failed",
  INSPECTION_EXPIRED         : "The premises inspection is past its re-inspection date",
}

/** A code this version does not know is shown as it came, never hidden. */
export function outletCodeLabel(code: OutletReadinessCode | OutletMealPlanBlocker): string {
  if (code in REASON_LABELS) return `Location: ${REASON_LABELS[code as GeographyReasonCode]}`
  return LABELS[code as keyof typeof LABELS] ?? code
}

/** Open, closed or not trading: one badge for a row or a header. */
export function tradingBadge(t: Pick<OutletTrading, "operational" | "acceptingOrders">): { label: string; badge: string } {
  if (t.acceptingOrders) return { label: "Open for orders", badge: "badge-success" }
  if (t.operational)     return { label: "Closed now",      badge: "badge-neutral" }
  return { label: "Not trading", badge: "badge-warning" }
}

/** Why an outlet that may trade is closed, or how it is being held open. */
export function openingNote(t: OutletTrading): string {
  const at = (iso: string | null) => (iso ? outletTime(iso, t.timezone) : null)
  const why = t.modeReason ? `. They said: ${t.modeReason}` : ""
  if (t.mode === "PAUSED")       return "Closed by the merchant until they open it again"
  if (t.mode === "FORCE_CLOSED") return `Closed by the merchant until ${at(t.modeUntil) ?? "they open it again"}${why}`
  if (t.mode === "FORCE_OPEN")   return `Opened by the merchant outside its hours until ${at(t.modeUntil) ?? "they close it"}`
  if (t.closedBecause === "NO_SCHEDULE") return "Closed: no opening hours set"
  if (t.open) return t.closesAt ? `Open until ${at(t.closesAt)}` : "Open"
  return t.opensAt ? `Opens ${at(t.opensAt)}` : "Closed"
}

/** An instant on the outlet's own clock. Fixed locale: the same on server and client. */
export function outletTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone || "UTC",
  }).format(new Date(iso))
}

/** Why an outlet's name, description or own profile was flagged. */
const FLAGS: Record<string, string> = {
  INAPPROPRIATE_NAME        : "Inappropriate name",
  INAPPROPRIATE_DESCRIPTION : "Inappropriate description",
  DUPLICATE_NAME_IN_CITY    : "Duplicate name in city",
  DUPLICATE_COORDINATES     : "Duplicate coordinates",
  POSSIBLE_IMPERSONATION    : "Its public name may impersonate a brand",
  DUPLICATE_DISPLAY_NAME    : "Its public name is another merchant's",
}
export const outletFlagLabel = (reason: string) => FLAGS[reason] ?? reason
