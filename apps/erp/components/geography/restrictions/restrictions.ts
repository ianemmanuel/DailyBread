import type { GeographicRestriction, GeographicRestrictionCategory, GeographicRestrictionEffects, GeographicRestrictionState } from "@repo/types/admin-app"

export const CATEGORY_LABELS: Record<GeographicRestrictionCategory, string> = {
  SECURITY            : "Security",
  CIVIL_UNREST        : "Civil unrest",
  INFRASTRUCTURE      : "Infrastructure",
  REGULATORY          : "Regulatory",
  ENVIRONMENTAL       : "Environmental",
  PERMANENT_NO_SERVICE: "Permanent no-service",
  OTHER               : "Other",
}

export const EFFECT_LABELS: Record<keyof GeographicRestrictionEffects, string> = {
  blocksRegistration    : "Outlet registration",
  blocksOrdering        : "Ordering",
  blocksPlatformDelivery: "Platform delivery",
  blocksMerchantDelivery: "Merchant delivery",
  blocksPickup          : "Pickup",
}

export const STATE_META: Record<GeographicRestrictionState, { label: string; cls: string }> = {
  SCHEDULED: { label: "Scheduled", cls: "bg-amber-50 text-amber-800 ring-amber-300" },
  ACTIVE   : { label: "Active",    cls: "bg-red-50 text-red-800 ring-red-300" },
  EXPIRED  : { label: "Expired",   cls: "bg-zinc-100 text-zinc-500 ring-zinc-300" },
  LIFTED   : { label: "Lifted",    cls: "bg-slate-100 text-slate-600 ring-slate-300" },
}

/** The effects that are on, as words: both delivery flags read "All delivery". */
export function describeEffects(e: GeographicRestrictionEffects): string {
  const parts: string[] = []
  if (e.blocksRegistration) parts.push(EFFECT_LABELS.blocksRegistration)
  if (e.blocksOrdering) parts.push(EFFECT_LABELS.blocksOrdering)
  if (e.blocksPlatformDelivery && e.blocksMerchantDelivery) parts.push("All delivery")
  else if (e.blocksPlatformDelivery) parts.push(EFFECT_LABELS.blocksPlatformDelivery)
  else if (e.blocksMerchantDelivery) parts.push(EFFECT_LABELS.blocksMerchantDelivery)
  if (e.blocksPickup) parts.push(EFFECT_LABELS.blocksPickup)
  return parts.join(" · ")
}

/** A fixed locale and zone: a time rendered on first paint must not differ between server and browser. */
export const fmtUtc = (iso: string) => new Date(iso).toLocaleString("en-GB", { timeZone: "UTC", dateStyle: "medium", timeStyle: "short" }) + " UTC"

export function describeWindow(r: Pick<GeographicRestriction, "startsAt" | "endsAt">): string {
  return `${fmtUtc(r.startsAt)} → ${r.endsAt ? fmtUtc(r.endsAt) : "until lifted"}`
}

/** What the restriction points at, in words. */
export function describeTarget(r: GeographicRestriction): string {
  if (r.operationalZone) return `Zone ${r.operationalZone.name} (${r.operationalZone.areaName})`
  if (r.marketplaceArea) return `Area ${r.marketplaceArea.name}`
  return "Drawn area"
}

/** "2026-12-15T10:30" (a datetime-local value, read as UTC) → ISO, or undefined when empty. */
export function utcInputToIso(v: string): string | undefined {
  if (!/^\d{4}-\d{2}-\d{2}T\d{2}:\d{2}$/.test(v)) return undefined // V8 reads some junk as a date
  const d = new Date(`${v}:00Z`)
  return Number.isNaN(d.getTime()) ? undefined : d.toISOString()
}

/** ISO → the datetime-local value that reads back as the same UTC instant. */
export function isoToUtcInput(iso: string | null): string {
  return iso ? new Date(iso).toISOString().slice(0, 16) : ""
}
