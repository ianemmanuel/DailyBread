import { formatMenuPrice, type HistoryEvent, type HistoryKind, type MenuCurrency, type MenuSchedule, type PriceRule } from "@/types"
import { priceRuleText, scheduleText } from "./catalogue-words"

/* What the audit rows say, in words. They were written over years by more than one
 * version of the backend: what is not known here is shown in its own words, never
 * left out. */

export const HISTORY_KIND: Record<HistoryKind, { title: string; noun: string }> = {
  items            : { title: "Items",         noun: "item" },
  offerings        : { title: "Listings",      noun: "listing" },
  menus            : { title: "Menus",         noun: "menu" },
  "modifier-groups": { title: "Option groups", noun: "option group" },
  "add-ons"        : { title: "Add-ons",       noun: "add-on" },
}

const ACTION: Record<string, string> = {
  "menu_item.created"       : "Item created",
  "menu_item.updated"       : "Item edited",
  "menu_item.status_changed": "Item status changed",
  "menu_item.deleted"       : "Item deleted",
  "menu_item.approved"      : "Item approved",
  "menu_item.sent_back"     : "Item sent back",
  "menu_item.suspended"     : "Item suspended everywhere",
  "menu_item.reinstated"    : "Item reinstated",
  "menu_item.banned"        : "Item banned",
  "menu_item.unbanned"      : "Item ban lifted",
  "meal.offered"            : "Put on sale at an outlet",
  "meal.withdrawn"          : "Taken off sale at an outlet",
  "meal.price_changed"      : "Outlet price changed",
  "meal.availability_changed": "Outlet availability changed",
  "meal.section_changed"    : "Moved to another section at an outlet",
  "meal.hidden"             : "Listing hidden",
  "meal.unhidden"           : "Listing shown again",
  "meal.suspended"          : "Listing suspended",
  "meal.reinstated"         : "Listing reinstated",
  "meal_escalation.created" : "Escalated to a country admin",
  "meal_escalation.resolved": "Escalation resolved",
  "modifier_group.created"  : "Option group created",
  "modifier_group.updated"  : "Option group edited",
  "modifier_group.deleted"  : "Option group deleted",
  "modifier_group.approved" : "Option group approved",
  "modifier_group.sent_back": "Option group sent back",
  "modifier_option.availability_changed"       : "Choice availability changed",
  "modifier_option.outlet_availability_changed": "Choice availability changed at an outlet",
  "add_on.created"          : "Add-on created",
  "add_on.updated"          : "Add-on edited",
  "add_on.archived"         : "Add-on archived",
  "add_on.restored"         : "Add-on restored",
  "add_on.approved"         : "Add-on approved",
  "add_on.sent_back"        : "Add-on sent back",
  "add_on.availability_changed"       : "Add-on availability changed",
  "add_on.outlet_availability_changed": "Add-on availability changed at an outlet",
  "catalogue_menu.created"  : "Menu created",
  "catalogue_menu.updated"  : "Menu edited",
  "catalogue_menu.published": "Menu published",
  "catalogue_menu.retired"  : "Menu retired",
  "catalogue_label.held"    : "Name held for review",
  "outlet_catalogue.menus_adopted": "Outlet started selling by menus",
  "outlet_section.arranged" : "Sections arranged at an outlet",
  "scheduled_change.created"  : "Change scheduled",
  "scheduled_change.cancelled": "Scheduled change cancelled",
  "scheduled_change.failed"   : "Scheduled change could not be made",
  "scheduled_change.no_effect": "Scheduled change made no difference",
}

const words = (code: string) => {
  const s = code.replace(/([a-z])([A-Z])/g, "$1 $2").replace(/[._-]+/g, " ").toLowerCase()
  return s.charAt(0).toUpperCase() + s.slice(1)
}

export const actionText = (action: string) => ACTION[action] ?? words(action)

const FIELD: Record<string, string> = {
  basePriceMinor: "Price", priceMinor: "Price", prepTimeMinutes: "Preparation time", isAvailable: "Available", until: "Sold out until", adminStatus: "Platform status",
  reviewStatus: "Review", images: "Photos", image: "Photo", slots: "Combo parts", itemIds: "Order of items", minSelect: "Least to choose", maxSelect: "Most to choose",
  groups: "Option groups", offered: "On sale", effectiveAt: "Set for", schedule: "When it is served", hiddenAt: "Hidden",
}

export const fieldText = (field: string) => FIELD[field] ?? words(field)

/** Ids of other rows: they tell a reader nothing. */
const HIDDEN = new Set(["menuId", "itemId", "outletId", "sectionId", "assignedToId", "id", "code"])

const DATE = /^\d{4}-\d\d-\d\dT[\d:.]+Z$/
const CODE = /^[A-Z][A-Z_]+$/

export const timeText = (iso: string) =>
  `${new Intl.DateTimeFormat("en-GB", { day: "numeric", month: "short", year: "numeric", hour: "2-digit", minute: "2-digit", timeZone: "UTC" }).format(new Date(iso))} UTC`

const isObject = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v)

export function valueText(field: string, v: unknown, currency: MenuCurrency): string {
  if (v === null || v === undefined || v === "") return "None"
  if (typeof v === "boolean") return v ? "Yes" : "No"
  if (typeof v === "number") return field.endsWith("Minor") ? formatMenuPrice(v, currency) : field === "prepTimeMinutes" ? `${v} minutes` : String(v)
  if (typeof v === "string") {
    if (field === "image") return "A photo"
    if (DATE.test(v)) return timeText(v)
    return CODE.test(v) ? words(v) : v
  }
  if (Array.isArray(v)) {
    if (v.length === 0) return "None"
    if (field === "images")  return v.length === 1 ? "1 photo" : `${v.length} photos`
    if (field === "itemIds") return v.length === 1 ? "1 item" : `${v.length} items`
    return v.map((x) => valueText("", x, currency)).join(", ")
  }
  if (!isObject(v)) return String(v)
  if (typeof v.mode === "string") {
    const rule = v as unknown as PriceRule
    return rule.mode === "EXACT" ? formatMenuPrice(rule.amountMinor, currency) : priceRuleText(rule, currency) ?? "The item's price"
  }
  if (Array.isArray(v.windows)) return scheduleText(v as unknown as MenuSchedule)
  if (typeof v.name === "string") {
    const more = [
      typeof v.priceMinor === "number" ? formatMenuPrice(v.priceMinor, currency) : null,
      typeof v.presence === "string" ? words(v.presence).toLowerCase() : null,
      Array.isArray(v.items) ? v.items.map((x) => valueText("", x, currency)).join(", ") : null,
      isObject(v.schedule) ? scheduleText(v.schedule as unknown as MenuSchedule) : null,
    ].filter(Boolean)
    return more.length ? `${v.name} (${more.join(", ")})` : v.name
  }
  return Object.entries(v).filter(([k]) => !HIDDEN.has(k)).map(([k, x]) => `${fieldText(k)}: ${valueText(k, x, currency)}`).join(", ") || "Set"
}

export interface ChangeLine { field: string; before: string | null; after: string | null }

/** What changed, a line a field. A side the row does not have is null: it was made, or removed. */
export function changeLines(changes: HistoryEvent["changes"], currency: MenuCurrency): ChangeLine[] {
  const { before, after } = (changes ?? {}) as { before?: Record<string, unknown>; after?: Record<string, unknown> }
  // An order is a list of ids, or of names: what moved is not read from two lists of them.
  if (Array.isArray(before) || Array.isArray(after)) return [{ field: "Order", before: null, after: "Changed" }]
  return [...new Set([...Object.keys(before ?? {}), ...Object.keys(after ?? {})])]
    .filter((k) => !HIDDEN.has(k) && !(before?.[k] == null && after?.[k] == null))
    .map((k) => {
      const [was, is] = [before && k in before ? valueText(k, before[k], currency) : null, after && k in after ? valueText(k, after[k], currency) : null]
      // The same number of photos, but others; or the same items in another order.
      return { field: fieldText(k), before: was, after: was !== null && was === is ? `${is}, changed` : is }
    })
}

const ACTOR = { ADMIN: "An admin", MERCHANT: "The merchant", SYSTEM: "The system" } as const

export function actorText({ actor, scheduledChangeId }: Pick<HistoryEvent, "actor" | "scheduledChangeId">): string {
  if (actor.type === "SYSTEM") return scheduledChangeId ? "The system, as the merchant scheduled" : ACTOR.SYSTEM
  return actor.name ? `${actor.name} (${actor.type === "ADMIN" ? "admin" : "merchant"})` : ACTOR[actor.type]
}
