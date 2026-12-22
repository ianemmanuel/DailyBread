import type { ApplicationRevisionItem, ApplicationTimelineEntry } from "@repo/types/merchant-app"

/*
 * Words for an application, merchant's or outlet's. What may be done with one
 * is the backend's answer (canEdit, canSubmit, canWithdraw, canStartNew).
 */

const FIELD_LABELS: Record<string, string> = {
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
  name              : "Outlet name",
  operatingFormatId : "Operating format",
  cityId            : "City",
  addressLine1      : "Street address",
  addressLine2      : "Address line 2",
  neighborhood      : "Neighborhood",
  postalCode        : "Postal code",
  latitude          : "Map location",
  longitude         : "Map location",
  phone             : "Phone",
  email             : "Email",
  bio               : "Short description",
  deliveryRadius    : "Delivery radius",
  deliveryFeeMinor  : "Delivery fee",
  minimumOrderMinor : "Minimum order",
}

export const EVENT_LABELS: Record<ApplicationTimelineEntry["event"], string> = {
  SUBMITTED         : "Submitted",
  RESUBMITTED       : "Resubmitted",
  REVISION_REQUESTED: "Changes requested",
  APPROVED          : "Approved",
  REJECTED          : "Not approved",
}

/** What a requested change is about; null for a general one. */
export function revisionSubject(item: ApplicationRevisionItem): string | null {
  if (item.target === "DOCUMENT") return item.documentTypeName ?? "Document"
  if (item.target === "FIELD" && item.field) return FIELD_LABELS[item.field] ?? "Your details"
  return null
}

/** The decision an applicant is acting on: the latest of its kind. */
export function latest(timeline: ApplicationTimelineEntry[], event: ApplicationTimelineEntry["event"]) {
  return timeline.findLast((e) => e.event === event) ?? null
}

/** An application still being worked on, by either side. */
export const isOpen = (status: string) => ["DRAFT", "SUBMITTED", "UNDER_REVIEW", "NEEDS_REVISION"].includes(status)

/** Fixed locale and zone: the server and the browser must print the same text. */
export const formatDay = (iso: string) =>
  new Date(iso).toLocaleDateString("en-GB", { day: "numeric", month: "short", year: "numeric", timeZone: "UTC" })
