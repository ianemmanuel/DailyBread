import type { AdminChoice, AdminGroup, DeclaredAllergen, GroupKind, MenuItemStatus } from "@/types"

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
