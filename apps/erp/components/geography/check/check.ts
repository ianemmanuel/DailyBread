import type { GeographyCapability, GeographyCheckResult, GeographyReasonCode } from "@repo/types/admin-app"

/*
 * The location check's display helpers (geography slice 8). Every decision is
 * the Go backend's (GET /admin/v1/geography/check); nothing here evaluates a
 * rule. Input parsing only shapes the request early: the backend validates
 * again and its 400 is shown as-is.
 */

export const REASON_LABELS: Record<GeographyReasonCode, string> = {
  COUNTRY_NOT_OPEN          : "The country is not open for this",
  OTHER_MARKETPLACE_AREA    : "The destination is in another marketplace area",
  LOCATION_RESTRICTED       : "A restriction applies here",
  OUTSIDE_MARKETPLACE_AREA  : "Outside every authorized marketplace area",
  DESTINATION_NOT_OPEN      : "The destination's zone is not taking orders",
  REGISTRATION_CLOSED       : "Outlet registration is off in this area",
  ARRANGEMENT_NOT_AVAILABLE : "Not configured or not active here",
  EXTERNAL_DELIVERY_DISABLED: "Delivery outside the area is off",
}

/** Geography's blockers on an outlet (go-live, meal plans; slice 9): Go's reasons, or "could not ask". */
export const OUTLET_GEOGRAPHY_LABELS: Record<GeographyReasonCode | "GEOGRAPHY_UNAVAILABLE", string> = {
  ...REASON_LABELS,
  GEOGRAPHY_UNAVAILABLE: "Geography could not be checked (Go backend unavailable); treated as not allowed",
}

export const CAPABILITY_LABELS: Record<GeographyCapability, string> = {
  registration    : "Outlet registration",
  ordering        : "Ordering",
  platformDelivery: "Platform delivery",
  merchantDelivery: "Merchant delivery",
  pickup          : "Pickup",
  mealPlans       : "Meal plans",
}

export interface CheckInput {
  latitude : string
  longitude: string
  /** A UTC "YYYY-MM-DDTHH:mm" from a datetime-local input; empty means now. */
  atUtc    : string
}

export type ParsedCheck =
  | { ok: true; query: string }
  | { ok: false; errors: Partial<Record<keyof CheckInput, string>> }

/** Builds the query string, or says which field is wrong. */
export function parseCheckInput(input: CheckInput): ParsedCheck {
  const errors: Partial<Record<keyof CheckInput, string>> = {}
  const lat = coordinate(input.latitude, 90)
  const lng = coordinate(input.longitude, 180)
  if (lat === null) errors.latitude = "A number from -90 to 90"
  if (lng === null) errors.longitude = "A number from -180 to 180"
  let at: string | null = null
  if (input.atUtc.trim() !== "") {
    const d = new Date(`${input.atUtc.trim()}:00.000Z`)
    if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(input.atUtc.trim()) || Number.isNaN(d.getTime())) errors.atUtc = "A date and time (UTC)"
    else at = d.toISOString()
  }
  if (Object.keys(errors).length > 0) return { ok: false, errors }
  const qs = new URLSearchParams({ latitude: String(lat), longitude: String(lng) })
  if (at) qs.set("at", at)
  return { ok: true, query: qs.toString() }
}

function coordinate(raw: string, limit: number): number | null {
  const t = raw.trim()
  if (t === "" || !/^[-+]?\d+(\.\d+)?$/.test(t)) return null
  const v = Number(t)
  return Number.isFinite(v) && v >= -limit && v <= limit ? v : null
}

/** "Nothing to show here": no area in the admin's scope covers the point (the server's empty result). */
export function isEmptyResult(r: GeographyCheckResult): boolean {
  return r.area === null
}

/** A fixed locale and zone (first paint must not differ between server and browser). */
export function formatUtc(iso: string): string {
  return new Date(iso).toLocaleString("en-GB", {
    timeZone: "UTC", year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit",
  }) + " UTC"
}
