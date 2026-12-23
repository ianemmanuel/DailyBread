import type {
  ComplianceSeverity, DocumentTypeConfig, DocumentTypeScope, EnforcementAction, MerchantDocumentActionStatus, RequirementRule, RequirementSetReason, VerificationMethod,
} from "@repo/types/admin-app"

/* The words for what the Go backend answers about documents. Nothing is decided here. */

export const SCOPE_LABEL: Record<DocumentTypeScope, string> = {
  MERCHANT      : "Merchant",
  OUTLET        : "Outlet",
  PAYOUT_ACCOUNT: "Payout proof (Finance)",
  CITY          : "City (legacy)",
}
export const scopeLabel = (dt: { scope: DocumentTypeScope }) => SCOPE_LABEL[dt.scope] ?? dt.scope

export const ACTION_LABEL: Record<EnforcementAction, string> = {
  WARN            : "Warn only",
  RESTRICT_ORDERS : "Stop new orders",
  SUSPEND_OUTLET  : "Suspend the outlet",
  SUSPEND_MERCHANT: "Suspend the merchant",
}

export const SEVERITY_LABEL: Record<ComplianceSeverity, string> = { CRITICAL: "Critical", MEDIUM: "Medium", LOW: "Low" }
export const SEVERITY_CLASS: Record<ComplianceSeverity, string> = { CRITICAL: "badge-danger", MEDIUM: "badge-warning", LOW: "badge-neutral" }

export const METHOD_LABEL: Record<VerificationMethod, string> = { MANUAL: "By an admin", EXTERNAL: "With the issuer", HYBRID: "Both" }

export const RULE_STATE: Record<RequirementRule["state"], { label: string; cls: string }> = {
  IN_FORCE : { label: "In force",  cls: "badge-success" },
  SCHEDULED: { label: "Scheduled", cls: "badge-info" },
  ENDED    : { label: "Ended",     cls: "badge-neutral" },
  CANCELLED: { label: "Cancelled", cls: "badge-neutral" },
}

export const DOCUMENT_STATUS: Record<MerchantDocumentActionStatus, { label: string; cls: string }> = {
  MISSING       : { label: "Missing",            cls: "badge-danger" },
  NOT_UPLOADED  : { label: "Not uploaded",       cls: "badge-neutral" },
  PENDING_REVIEW: { label: "Pending review",     cls: "badge-warning" },
  APPROVED      : { label: "Approved",           cls: "badge-success" },
  EXPIRING_SOON : { label: "Expiring soon",      cls: "badge-warning" },
  EXPIRED       : { label: "Expired",            cls: "badge-danger" },
  REJECTED      : { label: "Sent back",          cls: "badge-danger" },
  INVALIDATED   : { label: "No longer accepted", cls: "badge-danger" },
  EXPIRY_MISSING: { label: "Expiry date missing", cls: "badge-danger" },
}

/** One file's own status, as opposed to where its requirement stands. */
export const FILE_STATUS: Record<string, { label: string; cls: string }> = {
  PENDING    : { label: "Pending",            cls: "badge-warning" },
  APPROVED   : { label: "Approved",           cls: "badge-success" },
  REJECTED   : { label: "Sent back",          cls: "badge-danger" },
  EXPIRED    : { label: "Expired",            cls: "badge-danger" },
  INVALIDATED: { label: "No longer accepted", cls: "badge-danger" },
  SUPERSEDED : { label: "Replaced",           cls: "badge-neutral" },
  WITHDRAWN  : { label: "Withdrawn",          cls: "badge-neutral" },
}

/** Why an application's requirements were fixed when they were. */
export const SET_REASON: Record<RequirementSetReason, string> = {
  SUBMISSION   : "Fixed when it was submitted",
  BACKFILL     : "Fixed when this record was introduced",
  REEVALUATION : "Re-evaluated",
  SCOPE_CHANGED: "Fixed again because the business or outlet details changed",
}

/** Who one rule asks: "Bakery · Nairobi", or everyone. */
export function appliesTo(rule: Pick<RequirementRule, "city" | "merchantType" | "operatingFormat">): string {
  return [rule.merchantType?.name, rule.operatingFormat?.name, rule.city?.name].filter(Boolean).join(" · ") || "Everyone in the country"
}

export type Necessity = { label: "Required by law" | "Required" | "Optional" | "Depends" | "Not asked for"; cls: string }

export function ruleNecessity(rule: Pick<RequirementRule, "isRequired" | "legallyMandatory">): Necessity {
  if (rule.legallyMandatory) return { label: "Required by law", cls: "badge-danger" }
  return rule.isRequired ? { label: "Required", cls: "badge-warning" } : { label: "Optional", cls: "badge-neutral" }
}

/** What a document type asks now, over all its rules in force. */
export function typeNecessity(dt: Pick<DocumentTypeConfig, "requirements">): Necessity {
  const now = dt.requirements.filter((r) => r.state === "IN_FORCE")
  if (now.length === 0) return { label: "Not asked for", cls: "badge-neutral" }
  const all = now.map(ruleNecessity)
  return all.every((n) => n.label === all[0]!.label) ? all[0]! : { label: "Depends", cls: "badge-info" }
}

/** Expiry dates are calendar dates (midnight UTC of the stated day): shown as that day everywhere. */
export const calendarDay = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" }) : "—"

export const shortDay = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"

export const moment = (iso: string | null | undefined) =>
  iso ? new Date(iso).toLocaleString("en-GB", { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" }) : "—"
