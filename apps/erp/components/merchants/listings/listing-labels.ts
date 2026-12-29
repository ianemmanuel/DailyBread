import type { AdminOfferingRow, ListingBlocker } from "@/types"

/*
 * Words for the server's states. Pure lookups — the STATE always comes from
 * the backend; this file only names it.
 */

export const BLOCKER_LABEL: Record<ListingBlocker, string> = {
  LISTING_REMOVED   : "Removed from this outlet by the merchant",
  DISH_DELETED      : "Item deleted by the merchant",
  DISH_DRAFT        : "Item is still a draft",
  DISH_ARCHIVED     : "Item archived by the merchant (every outlet)",
  DISH_SUSPENDED    : "Item suspended by DailyBread (every outlet)",
  DISH_BANNED       : "Item banned by DailyBread (every outlet)",
  DISH_UNDER_REVIEW : "Item content flagged — waiting on a moderator",
  DISH_SENT_BACK    : "Item sent back — waiting on the merchant",
  OPTIONS_UNRESOLVED: "An option group is flagged or sent back",
  COMBO_INCOMPLETE  : "A compulsory part of this combo has nothing sold at this outlet",
  LISTING_SUSPENDED : "Listing suspended at this outlet",
  LISTING_HIDDEN    : "Listing hidden from the marketplace",
  SECTION_HIDDEN    : "Its section is hidden at this outlet by the merchant",
  NOT_ON_MENU       : "On none of the menus published at this outlet",
}

export const CONTROL_ACTION_LABEL: Record<string, string> = {
  "meal.hidden"     : "Hidden",
  "meal.unhidden"   : "Visibility restored",
  "meal.suspended"  : "Suspended",
  "meal.reinstated" : "Suspension lifted",
}

/** The merchant's side, in one word. Removal and archive outrank the daily
 *  switch, because they say more about why a customer cannot order it. */
export function merchantStateOf(l: Pick<AdminOfferingRow, "removedAt" | "isAvailable" | "item">): {
  label: string; badge: string
} {
  if (l.removedAt)       return { label: "Removed",   badge: "badge-neutral" }
  if (l.item.status === "ARCHIVED") return { label: "Archived",  badge: "badge-neutral" }
  if (l.item.status === "DRAFT")    return { label: "Draft", badge: "badge-neutral" }
  if (!l.isAvailable)    return { label: "Sold out", badge: "badge-warning" }
  return { label: "Available", badge: "badge-success" }
}

/** The platform's controls on THIS listing — never the merchant's switch. The
 *  two are independent, so a listing can carry both. */
export function platformStatesOf(
  l: Pick<AdminOfferingRow, "adminStatus" | "adminHiddenAt">,
): { label: string; badge: string }[] {
  const out: { label: string; badge: string }[] = []
  if (l.adminStatus === "SUSPENDED") out.push({ label: "Suspended", badge: "badge-danger" })
  if (l.adminStatus === "BANNED")    out.push({ label: "Banned",    badge: "badge-danger" })
  if (l.adminHiddenAt)               out.push({ label: "Hidden",    badge: "badge-warning" })
  return out.length ? out : [{ label: "No action", badge: "badge-neutral" }]
}

export const MERCHANT_STATE_OPTIONS = [
  { value: "available",   label: "Available" },
  { value: "unavailable", label: "Sold out" },
  { value: "draft",       label: "Draft" },
  { value: "archived",    label: "Archived" },
  { value: "removed",     label: "Removed" },
  { value: "every",       label: "Every listing, incl. removed" },
]

export const CONTROL_FILTER_OPTIONS = [
  { value: "none",      label: "No action" },
  { value: "hidden",    label: "Hidden" },
  { value: "suspended", label: "Suspended" },
]

/** The merchant's own changes to a listing. */
export const ACTIVITY_LABEL: Record<string, string> = {
  "meal.offered"             : "Put on sale here",
  "meal.withdrawn"           : "Taken off sale here",
  "meal.price_changed"       : "Changed the price here",
  "meal.availability_changed": "Marked sold out or available",
}
