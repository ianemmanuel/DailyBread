import type {
  MerchantOutletDetail, OutletAvailability, OutletReadinessCode, OutletTrading,
} from "@repo/types/merchant-app"

/*
 * Why an outlet is not trading, or not open, in the merchant's words. The
 * server decides and sends codes; this only phrases them.
 *
 * Wording rule (Go ADR-0003 decision 16): generic about Geography. Never a
 * restriction's reason, never how an area is configured.
 */

export interface TradingNote {
  code     : string
  title    : string
  detail   : string
  /** Where the merchant can fix it themselves, if anywhere. */
  action?  : { label: string; href: string }
  /** On DailyBread's side: shown as waiting, not as something to do. */
  platform?: boolean
}

type Copy = Omit<TradingNote, "code">

const NOT_HERE: Copy = {
  title   : "Ordering isn't available at this location right now",
  detail  : "This is on our side, nothing for you to do. Contact support if it continues.",
  platform: true,
}
const OUTSIDE: Copy = {
  title   : "This location is outside the areas we currently serve",
  detail  : "Ordering isn't available here. Contact support if you think this is wrong.",
  platform: true,
}
const INSPECTION: Copy = {
  title   : "A premises inspection is needed",
  detail  : "Our team arranges the visit. See Premises inspection on this page.",
  platform: true,
}

/* A country's policy decides how much this weighs: a REVIEW our team may pass,
 * or a BLOCKER, which nobody can set aside. */
const PAYOUT_REVIEW: Copy = {
  title : "No verified payout account",
  detail: "Our team looks at this outlet before it starts, because it has none yet. Adding one now can save the wait.",
  action: { label: "Payouts", href: "/settings/payouts" },
}
const PAYOUT_REQUIRED: Copy = {
  title : "A verified payout account is required",
  detail: "The law where this outlet is asks for one before it starts. It can't be activated until your account is verified.",
  action: { label: "Payouts", href: "/settings/payouts" },
}

const COPY: Record<OutletReadinessCode, Copy> = {
  MERCHANT_NOT_ACTIVE: {
    title : "Your business account isn't active",
    detail: "None of your locations can take orders until it is. Contact support if you don't know why.",
  },
  PROFILE_MISSING: {
    title : "Your public profile isn't set up",
    detail: "Customers need to see who they're buying from.",
    action: { label: "Set up your profile", href: "/settings/profile" },
  },
  PROFILE_UNDER_REVIEW: {
    title : "Your public profile is being reviewed",
    detail: "If it was sent back to you, change what was asked and save it.",
    action: { label: "Public profile", href: "/settings/profile" },
  },
  OUTLET_PENDING_ACTIVATION: {
    title   : "Waiting for activation",
    detail  : "It starts trading once it is activated. You can keep setting it up meanwhile.",
    platform: true,
  },
  OUTLET_SUSPENDED: {
    title : "Suspended by our team",
    detail: "Check your email for the reason, or contact support.",
  },
  OUTLET_SUSPENDED_COMPLIANCE: {
    title : "Suspended: a required document is not in order",
    detail: "Put it right under Documents on this page, or with your business documents. The outlet returns by itself once the document is approved.",
    action: { label: "Business documents", href: "/settings/documents" },
  },
  OUTLET_DECOMMISSIONED: {
    title : "This outlet is closed",
    detail: "It can only trade again after a new application is approved.",
  },
  REVIEW_REJECTED: {
    title : "This outlet's details were sent back to you",
    detail: "Change what was asked below and save. It goes back for review by itself.",
  },
  OUTLET_UNDER_REVIEW: {
    title   : "This outlet's details are being reviewed",
    detail  : "Our team is checking them. Nothing for you to do.",
    platform: true,
  },
  PENDING_DOCUMENTS: {
    title : "A required document is missing or not approved yet",
    detail: "Upload it under Documents on this page, or with your business documents, if you haven't already.",
    action: { label: "Business documents", href: "/settings/documents" },
  },
  NOTHING_TO_SELL: {
    title : "Nothing is on sale here",
    detail: "Put at least one meal on sale at this outlet.",
    action: { label: "Your meals", href: "/meals" },
  },
  SCHEDULE_MISSING: {
    title : "No opening hours",
    detail: "Without hours the outlet stays closed to customers. Set them on this page.",
  },
  PAYOUT_ACCOUNT_UNVERIFIED: PAYOUT_REVIEW,
  SUSPENSION_OPEN: {
    title : "A suspension is still open",
    detail: "Contact support if you don't know why.",
  },
  MANUAL_ACTIVATION: {
    title   : "Our team activates new outlets here",
    detail  : "We'll do it once everything else is in place.",
    platform: true,
  },
  INSPECTION_REQUIRED   : INSPECTION,
  INSPECTION_SCHEDULED  : { ...INSPECTION, title: "A premises inspection is booked" },
  INSPECTION_IN_PROGRESS: { ...INSPECTION, title: "A premises inspection is underway" },
  INSPECTION_FAILED     : {
    title : "The last premises inspection wasn't passed",
    detail: "Put right what it found. See Premises inspection on this page.",
  },
  INSPECTION_EXPIRED    : { ...INSPECTION, title: "The premises inspection is out of date" },

  OUTSIDE_MARKETPLACE_AREA : OUTSIDE,
  OTHER_MARKETPLACE_AREA   : OUTSIDE,
  COUNTRY_NOT_OPEN         : {
    title   : "Ordering isn't open in your country yet",
    detail  : "We'll let you know when customers can order.",
    platform: true,
  },
  ARRANGEMENT_NOT_AVAILABLE: {
    title   : "Ordering isn't open in this area yet",
    detail  : "We'll let you know when it is.",
    platform: true,
  },
  LOCATION_RESTRICTED       : NOT_HERE,
  DESTINATION_NOT_OPEN      : NOT_HERE,
  REGISTRATION_CLOSED       : NOT_HERE,
  EXTERNAL_DELIVERY_DISABLED: NOT_HERE,
}

/** A code this version does not know still shows as something to ask about. */
const UNKNOWN: Copy = { title: "Something is holding this outlet back", detail: "Contact support and we'll tell you what it is." }

/**
 * What stands between the outlet and trading. One waiting for activation is
 * told what activation needs; any other, why it is not trading.
 */
export function tradingNotes(outlet: Pick<MerchantOutletDetail, "status" | "trading" | "readiness">): TradingNote[] {
  const items = outlet.status === "PENDING_ACTIVATION" ? outlet.readiness.items.filter((i) => i.severity !== "INFO") : []
  const required = items.some((i) => i.code === "PAYOUT_ACCOUNT_UNVERIFIED" && i.severity === "BLOCKER")
  const codes = outlet.status === "PENDING_ACTIVATION" ? items.map((i) => i.code) : outlet.trading.reasons
  return [...new Set(codes)].map((code) => ({
    code,
    ...(code === "PAYOUT_ACCOUNT_UNVERIFIED" && required ? PAYOUT_REQUIRED : COPY[code] ?? UNKNOWN),
  }))
}

/** One word for a card or a header. */
export function tradingLabel(t: Pick<OutletTrading, "operational" | "acceptingOrders">): "Open" | "Closed" | "Not trading" {
  return t.acceptingOrders ? "Open" : t.operational ? "Closed" : "Not trading"
}

/** What an outlet that may trade is doing now, and what happens next. */
export function openingLine(a: OutletTrading): string {
  const until = a.modeUntil ? outletTime(a.modeUntil, a.timezone) : null
  if (a.mode === "PAUSED")       return "You closed this outlet. It stays closed until you open it again."
  if (a.mode === "FORCE_CLOSED") return `You closed this outlet${a.modeReason ? ` (${a.modeReason})` : ""}. It follows its opening hours again ${until ?? "later"}.`
  if (a.mode === "FORCE_OPEN")   return `You opened this outlet outside its hours. It follows them again ${until ?? "later"}.`
  if (a.closedBecause === "NO_SCHEDULE") return "Closed: it has no opening hours yet."
  if (a.open) return a.closesAt ? `Open until ${outletTime(a.closesAt, a.timezone)}.` : "Open."
  return a.opensAt ? `Closed. Opens ${outletTime(a.opensAt, a.timezone)}.` : "Closed. No opening time is coming up."
}

/** On the outlet's own clock, whatever clock the device is on. */
export function outletTime(iso: string, timezone: string): string {
  return new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", hour: "2-digit", minute: "2-digit", timeZone: timezone || "UTC",
  }).format(new Date(iso))
}

const PERIODS = [30, 60, 120, 240, 480, 1440]

/** The periods the platform lets a merchant choose, in minutes; none until it sets a longest. */
export function overridePeriods(a: Pick<OutletAvailability, "longestOverrideMinutes">): number[] {
  const longest = a.longestOverrideMinutes
  return longest === null ? [] : PERIODS.filter((m) => m <= longest)
}

export const periodLabel = (minutes: number): string =>
  minutes < 60 ? `${minutes} minutes` : minutes === 60 ? "1 hour" : `${minutes / 60} hours`
