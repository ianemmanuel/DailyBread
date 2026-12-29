/*
 * The admin actions that must be backed by a controlled reason
 * (AdminActionReason.appliesTo). Each key IS the action's audit verb, so a
 * reason's applicability, the audit trail and the action are named once. The Go
 * backend decides which reasons an admin may give (its docs/reasons.md).
 *
 * Restoring actions (approve, unhide, reinstate, unban) take no reason: they
 * end a sanction rather than impose one, and carry an optional internal note.
 */
export const ReasonActions = {
  /** Dish-wide: send the dish's own words back for revision. */
  DISH_SEND_BACK : "menu_item.sent_back",
  /** Dish-wide: suspend the dish at every outlet. */
  DISH_SUSPEND   : "menu_item.suspended",
  /** Dish-wide: ban the dish. */
  DISH_BAN       : "menu_item.banned",
  /** Dish-wide: send an option group's wording back. */
  GROUP_SEND_BACK: "modifier_group.sent_back",
  /** One listing: quietly take it off the marketplace. */
  LISTING_HIDE   : "meal.hidden",
  /** One listing: suspend it at its outlet. */
  LISTING_SUSPEND: "meal.suspended",
  /** Applications, of merchants and of outlets. */
  MERCHANT_REJECT        : "merchant_application.rejected",
  MERCHANT_NEEDS_REVISION: "merchant_application.needs_revision",
  OUTLET_REJECT          : "outlet_application.rejected",
  OUTLET_NEEDS_REVISION  : "outlet_application.needs_revision",
} as const

export type ReasonAction = (typeof ReasonActions)[keyof typeof ReasonActions]

/** What an admin reads for each action, in reason pickers and the library. */
export const REASON_ACTION_LABEL: Record<ReasonAction, string> = {
  "menu_item.sent_back"     : "Send back item",
  "menu_item.suspended"     : "Suspend item",
  "menu_item.banned"        : "Ban item",
  "modifier_group.sent_back": "Send back options",
  "meal.hidden"             : "Hide listing",
  "meal.suspended"          : "Suspend listing",
  "merchant_application.rejected"      : "Reject merchant application",
  "merchant_application.needs_revision": "Request merchant revision",
  "outlet_application.rejected"        : "Reject outlet application",
  "outlet_application.needs_revision"  : "Request outlet revision",
}

/**
 * The reserved code for "none of the predefined reasons fit". Never a stored
 * reason row: it is an exception path with its own rules (country or global
 * admins only, merchant explanation mandatory), enforced by the backend.
 */
export const OTHER_REASON_CODE = "OTHER"

/** The least an "Other" merchant explanation must say. */
export const OTHER_MIN_LENGTH = 20
