import {
  formatMenuPrice, type AdminChoice, type AdminGroup, type DeclaredAllergen, type GroupKind, type MenuCurrency, type MenuHours, type MenuItemStatus,
  type MenuSchedule, type MenuStatus, type PendingChange, type PriceRule, type ScheduledChangeStatus,
} from "@/types"

/* Words for the server's states. Pure lookups: the STATE always comes from the backend. */

export const REVIEW_BADGE: Record<string, string> = {
  AUTO_APPROVED: "badge-neutral", FLAGGED: "badge-warning", MANUALLY_APPROVED: "badge-success", MANUALLY_REJECTED: "badge-danger",
}
export const REVIEW_LABEL: Record<string, string> = {
  AUTO_APPROVED: "Auto-approved", FLAGGED: "Flagged", MANUALLY_APPROVED: "Approved", MANUALLY_REJECTED: "Sent back",
}

/* "All" carries an explicit `status=all`: an absent param is indistinguishable
 * from a first visit, so the work-queue default would re-apply itself and the
 * tab could never be selected. */
export const REVIEW_TABS = [
  { value: "FLAGGED",           label: "Flagged" },
  { value: "all",               label: "All" },
  { value: "MANUALLY_REJECTED", label: "Sent back" },
  { value: "MANUALLY_APPROVED", label: "Approved" },
  { value: "AUTO_APPROVED",     label: "Auto-approved" },
]

export const MENU_STATUS: Record<MenuItemStatus, { label: string; badge: string; hint: string | null }> = {
  ACTIVE  : { label: "On the menu", badge: "badge-success", hint: null },
  DRAFT   : { label: "Draft",       badge: "badge-neutral", hint: "The merchant has not put this on the menu yet. It is reviewed once they do." },
  ARCHIVED: { label: "Archived",    badge: "badge-neutral", hint: "The merchant has taken this off the menu everywhere, so no customer sees it whatever the verdict." },
}

/** What screening found in an item. The backend validates the filter against the same names. */
export const ITEM_FLAG: Record<string, { short: string; long: string }> = {
  INAPPROPRIATE_NAME       : { short: "Name",         long: "the name" },
  INAPPROPRIATE_DESCRIPTION: { short: "Description",  long: "the description" },
  INAPPROPRIATE_PORTION    : { short: "Portion size", long: "the portion size" },
  INAPPROPRIATE_INGREDIENTS: { short: "Ingredients",  long: "the ingredients" },
  INAPPROPRIATE_OPTION     : { short: "Combo parts",  long: "the name of one of the combo's parts" },
  INAPPROPRIATE_MODIFIER   : { short: "Options",      long: "one of the option groups" },
}

/** What screening found in a group or an add-on: their own reasons, separate from an item's. */
export const SHARED_FLAG: Record<string, string> = {
  INAPPROPRIATE_NAME       : "name",
  INAPPROPRIATE_DESCRIPTION: "description",
  INAPPROPRIATE_OPTION     : "a choice's name",
  // A new one (usually a copy) with the exact words of one still held.
  MATCHES_UNRESOLVED_GROUP : "same wording as one under review or sent back",
}

export const KIND_LABEL: Record<GroupKind, string> = { VARIANT: "Variant", MODIFIER: "Choice", ADD_ON: "Add-ons" }

export function ruleText(g: Pick<AdminGroup, "required" | "minSelect" | "maxSelect">): string {
  if (!g.required) return `optional · up to ${g.maxSelect}`
  return g.minSelect === g.maxSelect ? `must choose ${g.minSelect}` : `must choose ${g.minSelect} to ${g.maxSelect}`
}

/** Not declared and none are different answers, and neither is ever shown as the other. */
export function allergenText(allergens: DeclaredAllergen[] | null): string {
  if (allergens === null) return "Not declared by the merchant"
  if (allergens.length === 0) return "None, the merchant says"
  const names = (presence: DeclaredAllergen["presence"]) => allergens.filter((a) => a.presence === presence).map((a) => a.name).join(", ")
  const contains = names("CONTAINS"), may = names("MAY_CONTAIN")
  return [contains && `Contains ${contains}`, may && `May contain ${may}`].filter(Boolean).join(". ")
}

/** Why customers are not shown a choice, or cannot pick it; null when they can. */
export function choiceNote(c: AdminChoice): string | null {
  if (c.addOn?.archived) return "archived"
  if (c.addOn?.reviewStatus === "FLAGGED") return "under review"
  if (c.addOn?.reviewStatus === "MANUALLY_REJECTED") return "sent back"
  return c.isAvailable ? null : "sold out"
}

export const itemsPhrase = (n: number) => (n === 1 ? "1 item" : `${n} items`)

// ─── Prices, times and menus ─────────────────────────────────────────────────

/** "10% less than the item's price", or null when it is the item's price. */
export function priceRuleText(rule: PriceRule, currency: MenuCurrency): string | null {
  switch (rule.mode) {
    case "INHERITED" : return null
    case "EXACT"     : return "this outlet's own price"
    case "FIXED"     : return `${formatMenuPrice(Math.abs(rule.amountMinor), currency)} ${rule.amountMinor < 0 ? "less" : "more"} than the item's price`
    case "PERCENTAGE": return `${Math.abs(rule.bps) / 100}% ${rule.bps < 0 ? "less" : "more"} than the item's price`
  }
}

/** A time as the merchant set it, on the clock they set it on. Fixed locale: the same on server and client. */
export const localTimeText = (c: Pick<PendingChange, "localTime" | "timezone">) =>
  `${new Intl.DateTimeFormat("en-GB", {
    weekday: "short", day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC",
  }).format(new Date(`${c.localTime}:00Z`))} (${c.timezone.replaceAll("_", " ")} time)`

/** What a scheduled change does. */
export function changeText(c: Pick<PendingChange, "kind" | "price">, currency: MenuCurrency): string {
  if (c.kind === "MENU_PUBLISH") return "Publish the menu"
  if (c.kind === "MENU_RETIRE")  return "Retire the menu"
  const to = !c.price ? "another price"
    : c.price.mode === "EXACT" ? formatMenuPrice(c.price.amountMinor, currency)
    : priceRuleText(c.price, currency) ?? "the item's price"
  return `${c.kind === "ITEM_PRICE" ? "Item price" : "Price at this outlet"} becomes ${to}`
}

export const MENU_STATE: Record<MenuStatus, { label: string; badge: string }> = {
  DRAFT    : { label: "Draft",     badge: "badge-neutral" },
  PUBLISHED: { label: "Published", badge: "badge-success" },
  RETIRED  : { label: "Retired",   badge: "badge-neutral" },
}

export const CHANGE_STATE: Record<ScheduledChangeStatus, { label: string; badge: string }> = {
  PENDING  : { label: "Waiting",       badge: "badge-warning" },
  APPLIED  : { label: "Happened",      badge: "badge-success" },
  NO_EFFECT: { label: "Made no difference", badge: "badge-neutral" },
  FAILED   : { label: "Did not happen", badge: "badge-danger" },
  CANCELLED: { label: "Cancelled",     badge: "badge-neutral" },
}

const range = (h: MenuHours) => h.openTime === "00:00" && h.closeTime === "00:00" ? "all day"
  : `${h.openTime}–${h.closeTime}${h.closeTime <= h.openTime ? " the next day" : ""}`

/** "Mon, Tue 07:00–11:00; Sat 22:00–02:00 the next day", on each outlet's own clock. */
export function scheduleText(s: MenuSchedule): string {
  const byHours = new Map<string, string[]>()
  for (const w of s.windows) {
    const day = w.dayOfWeek.charAt(0) + w.dayOfWeek.slice(1, 3).toLowerCase()
    byHours.set(range(w), [...(byHours.get(range(w)) ?? []), day])
  }
  const week  = s.alwaysOn ? "Always" : [...byHours].map(([hours, days]) => `${days.join(", ")} ${hours}`).join("; ") || "No weekly hours"
  const dates = s.dates.map((d) => `${d.date} ${d.hours.map(range).join(", ") || "not served"}`)
  return dates.length ? `${week}. Special dates: ${dates.join("; ")}` : week
}
