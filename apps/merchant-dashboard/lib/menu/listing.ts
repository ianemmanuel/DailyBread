import { outletTime } from "@/lib/outlets/trading"
import type { MenuOffering } from "@/lib/queries/menu"

/*
 * What customers are shown of an item at one outlet, in the merchant's words. The
 * backend decides (`blockers`, `serving`, `missing`); this only says it. Nothing
 * here is a rule: an unknown reason is still said, never dropped.
 */

/** Why customers are not shown it, and what to do. In the order it is worth fixing. */
const WHY: Record<string, string> = {
  LISTING_REMOVED   : "it isn't sold here any more",
  DISH_DELETED      : "it was deleted",
  DISH_BANNED       : "DailyBread removed it",
  DISH_SUSPENDED    : "DailyBread suspended it",
  LISTING_SUSPENDED : "DailyBread suspended it at this location",
  LISTING_HIDDEN    : "DailyBread hid it at this location",
  DISH_DRAFT        : "it is a draft: put it on the menu first",
  DISH_ARCHIVED     : "it is archived: bring it back to sell it",
  DISH_SENT_BACK    : "changes were asked for",
  DISH_UNDER_REVIEW : "its wording is being reviewed",
  OPTIONS_UNRESOLVED: "one of its option groups is held in review",
  COMBO_INCOMPLETE  : "a compulsory part of this combo has nothing sold here",
  SECTION_HIDDEN    : "this location hides its section",
  NOT_ON_MENU       : "it is on none of the menus published here",
}

export function whyHidden(blockers: string[]): string[] {
  const known = Object.keys(WHY).filter((code) => blockers.includes(code)).map((code) => WHY[code]!)
  return known.length === blockers.length ? known : [...known, "DailyBread is holding it back"]
}

export interface CustomerState {
  /** hidden: not shown at all. shown: shown, and can't be ordered now. selling: both. */
  kind: "hidden" | "shown" | "selling"
  text: string
}

/** The item as customers see it at the outlet now, the outlet's own hours aside. */
export function customerState(o: Pick<MenuOffering, "blockers" | "serving" | "missing" | "isAvailable" | "soldOutUntil">, timezone: string | null): CustomerState {
  if (o.blockers.length > 0) return { kind: "hidden", text: `Customers don't see it: ${whyHidden(o.blockers).join("; ")}.` }
  const at = (iso: string | null) => (iso && timezone ? outletTime(iso, timezone) : null)
  if (!o.isAvailable) {
    const back = at(o.soldOutUntil)
    return { kind: "shown", text: `Customers see it as sold out${back ? ` until ${back}` : ""}.` }
  }
  if (o.missing.length > 0) return { kind: "shown", text: "Customers see it, and can't order it: too little is left to choose." }
  if (o.serving && !o.serving.now) {
    const next = at(o.serving.nextAt)
    return { kind: "shown", text: next ? `Customers see it, and can order it from ${next}.` : "Customers see it, and none of its menus has a time coming up." }
  }
  const until = at(o.serving?.until ?? null)
  return { kind: "selling", text: `Customers see it${until ? `, served until ${until}` : ""}.` }
}
