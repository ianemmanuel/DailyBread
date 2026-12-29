import { ReasonActions, type ReasonAction } from "@repo/types/enums"
import type { ReviewFinding, ReviewKind, ReviewMatch } from "@/types/review.types"

/** Where each kind of application lives. */
export const REVIEW_KINDS: Record<ReviewKind, { api: string; reasons: Record<"reject" | "needs-revision", ReasonAction>; fields: Record<string, string> }> = {
  merchant: {
    api    : "/api/merchants/applications",
    reasons: { reject: ReasonActions.MERCHANT_REJECT, "needs-revision": ReasonActions.MERCHANT_NEEDS_REVISION },
    // The fields a revision may point at: the Go backend's list.
    fields: {
      legalBusinessName : "Legal business name",
      registrationNumber: "Registration number",
      taxId             : "Tax ID",
      businessEmail     : "Business email",
      businessPhone     : "Business phone",
      ownerFirstName    : "Owner first name",
      ownerLastName     : "Owner last name",
      ownerPhone        : "Owner phone",
      ownerEmail        : "Owner email",
      businessAddress   : "Business address",
      addressLine2      : "Address line 2",
      postalCode        : "Postal code",
    },
  },
  outlet: {
    api    : "/api/merchants/outlet-applications",
    reasons: { reject: ReasonActions.OUTLET_REJECT, "needs-revision": ReasonActions.OUTLET_NEEDS_REVISION },
    fields: {
      name             : "Outlet name",
      operatingFormatId: "Operating format",
      cityId           : "City",
      addressLine1     : "Address",
      addressLine2     : "Address line 2",
      neighborhood     : "Neighbourhood",
      postalCode       : "Postal code",
      location         : "Map location",
      phone            : "Phone",
      email            : "Email",
      bio              : "Description",
      deliveryRadius   : "Delivery radius",
      deliveryFeeMinor : "Delivery fee",
      minimumOrderMinor: "Minimum order",
    },
  },
}

export const RISK_LABEL: Record<string, string> = {
  BANNED_MERCHANT     : "Shares details with a banned merchant",
  SUSPENDED_MERCHANT  : "Shares details with a suspended merchant",
  REJECTED_APPLICATION: "Shares details with a rejected application",
  DECOMMISSIONED_OUTLET      : "Resembles an outlet this merchant closed",
  REJECTED_OUTLET_APPLICATION: "Resembles an outlet application this merchant was refused",
  OUTLET_REASSESSMENT : "Reopens a decommissioned outlet",
  REVIEWER_FLAGGED    : "Flagged by a reviewer",
}

const MATCH_ON: Record<string, string> = {
  REGISTRATION_NUMBER: "registration number",
  TAX_NUMBER         : "tax number",
  LOGIN              : "login",
  EMAIL              : "email",
  PHONE              : "phone",
  LOCATION           : "location",
  ADDRESS            : "address",
  NAME               : "name",
}

const MATCH_KIND: Record<ReviewMatch["kind"], { label: string; path: string }> = {
  BANNED_MERCHANT            : { label: "banned merchant",             path: "/merchants/accounts" },
  SUSPENDED_MERCHANT         : { label: "suspended merchant",          path: "/merchants/accounts" },
  REJECTED_APPLICATION       : { label: "rejected application",        path: "/merchants/applications" },
  DECOMMISSIONED_OUTLET      : { label: "decommissioned outlet",       path: "/outlets" },
  REJECTED_OUTLET_APPLICATION: { label: "rejected outlet application", path: "/outlets/applications" },
}

/** What a match is, and where to read it. */
export const matchKind = (m: ReviewMatch) => ({ label: MATCH_KIND[m.kind].label, href: `${MATCH_KIND[m.kind].path}/${m.id}` })

export const matchedOn = (m: ReviewMatch) => m.on.map((c) => MATCH_ON[c] ?? c.toLowerCase()).join(", ")

const BLOCKED: Record<string, string> = {
  ESCALATED_BY_YOU        : "You escalated this application, so you can no longer act on it.",
  RECOMMENDED_BY_YOU      : "You recommended this approval. Another authorised admin must decide it.",
  NOT_ASSIGNED_REVIEWER   : "It is assigned to another reviewer. Only they can act on it unless it is reassigned.",
  NOT_CLAIMED             : "Nobody holds this application. Claim it before acting on it.",
  ESCALATION_RECEIVER_ONLY: "It was escalated and waits for an admin who receives escalations.",
  SENIOR_APPROVER_ONLY    : "It waits for a second approval by an admin who can approve high-risk applications.",
}

/** Why the viewer cannot decide, or null when there is nothing to explain. */
export const blockedMessage = (code: string) => BLOCKED[code] ?? null

/**
 * The approval as the dialog shows it: what forbids it outright, and what an
 * admin allowed to override must justify. A preview: the backend checks the
 * live application again on approval.
 */
export function approvalPlan(findings: ReviewFinding[], canOverride: boolean) {
  const blocking = findings.filter((f) => !f.overridable || !canOverride)
  return { blocking, toJustify: blocking.length ? [] : findings }
}

export function formatDuration(seconds: number): string {
  const minutes = Math.floor(seconds / 60)
  if (minutes < 1) return "under a minute"
  const [d, h, m] = [Math.floor(minutes / 1440), Math.floor((minutes % 1440) / 60), minutes % 60]
  if (d) return h ? `${d}d ${h}h` : `${d}d`
  return h ? (m ? `${h}h ${m}m` : `${h}h`) : `${m}m`
}

/** Which submitted fields differ between two rounds. */
export function changedFields(before: Record<string, unknown>, after: Record<string, unknown>): string[] {
  return [...new Set([...Object.keys(before), ...Object.keys(after)])]
    .filter((k) => (before[k] ?? null) !== (after[k] ?? null))
    .sort()
}
