/*
 * Customer-domain enums.
 *
 * Hand-declared rather than re-exported from Prisma, the same convention the
 * other enum files here follow: frontend apps must never pull @repo/db in, and
 * TS enums are not structurally compatible across declarations, so the cast
 * happens once at the Prisma boundary in the backend.
 */

export const ConsumerStatus = {
  ACTIVE   : "ACTIVE",
  SUSPENDED: "SUSPENDED",
  DELETED  : "DELETED",
} as const
export type ConsumerStatus = (typeof ConsumerStatus)[keyof typeof ConsumerStatus]

/**
 * Why a customer's address can or cannot be served. Mirrors
 * customer.serviceability.ts exactly — the backend returns the code and the
 * customer app owns the wording, the same split every outlet reason code makes.
 */
export const ServiceabilityStatus = {
  /** Geography allows ordering to this point (decision 5). Not a promise that
   *  any outlet delivers here: that is each outlet's delivery answer. */
  ELIGIBLE                : "ELIGIBLE",
  /** No authorized marketplace area holds the point. */
  OUTSIDE_MARKETPLACE_AREA: "OUTSIDE_MARKETPLACE_AREA",
  /** The point's country is not open to customers. */
  COUNTRY_NOT_OPEN        : "COUNTRY_NOT_OPEN",
  /** A geographic restriction covers the point. Generic by design (decision
   *  16): a restriction's category and reason are never sent. */
  LOCATION_RESTRICTED     : "LOCATION_RESTRICTED",
  /** The zone holding the point does not take orders (not activated, or
   *  ordering off). */
  DESTINATION_NOT_OPEN    : "DESTINATION_NOT_OPEN",
} as const
export type ServiceabilityStatus = (typeof ServiceabilityStatus)[keyof typeof ServiceabilityStatus]

/** How the discovery feed is ordered. RELEVANCE is the default, as on every
 *  marketplace; how it weighs is the Go backend's (storefront/internal/discovery). */
export const DiscoverySort = {
  RELEVANCE    : "RELEVANCE",
  DISTANCE     : "DISTANCE",
  RATING       : "RATING",
  DELIVERY_TIME: "DELIVERY_TIME",
} as const
export type DiscoverySort = (typeof DiscoverySort)[keyof typeof DiscoverySort]

/**
 * Why a dish cannot currently be ordered. A customer is shown the dish anyway
 * (greyed out, exactly as Uber Eats and DoorDash do) — hiding it would make a
 * regular think the restaurant stopped selling their usual.
 */
export const MenuItemUnavailableReason = {
  /** 86'd at this outlet today. */
  OUT_OF_STOCK   : "OUT_OF_STOCK",
  /** Its menus do not serve it at this hour. */
  OUTSIDE_SERVING_HOURS: "OUTSIDE_SERVING_HOURS",
  /** The outlet is shut right now. */
  OUTLET_CLOSED  : "OUTLET_CLOSED",
} as const
export type MenuItemUnavailableReason =
  (typeof MenuItemUnavailableReason)[keyof typeof MenuItemUnavailableReason]

/** Why a selection cannot be ordered as it stands. All of them are told at once. */
export const QuoteProblemCode = {
  EMPTY_SELECTION: "EMPTY_SELECTION",
  OUTLET_CLOSED: "OUTLET_CLOSED",
  OUTLET_DOES_NOT_DELIVER: "OUTLET_DOES_NOT_DELIVER",
  ITEM_NOT_SOLD_HERE: "ITEM_NOT_SOLD_HERE",
  ITEM_SOLD_OUT: "ITEM_SOLD_OUT",
  ITEM_OUTSIDE_SERVING_HOURS: "ITEM_OUTSIDE_SERVING_HOURS",
  CHOICE_NOT_ON_ITEM: "CHOICE_NOT_ON_ITEM",
  CHOICE_UNAVAILABLE: "CHOICE_UNAVAILABLE",
  REQUIRED_CHOICE_MISSING: "REQUIRED_CHOICE_MISSING",
  TOO_MANY_CHOICES: "TOO_MANY_CHOICES",
  PART_NOT_OFFERED: "PART_NOT_OFFERED",
  PART_UNAVAILABLE: "PART_UNAVAILABLE",
  REQUIRED_PART_MISSING: "REQUIRED_PART_MISSING",
  BELOW_MINIMUM_ORDER: "BELOW_MINIMUM_ORDER",
} as const
export type QuoteProblemCode = (typeof QuoteProblemCode)[keyof typeof QuoteProblemCode]

/** What became of the price a customer agreed to. PRICE_CHANGED: ask them again. */
export const QuoteReview = {
  NONE               : "NONE",
  SAME               : "SAME",
  PRICE_CHANGED      : "PRICE_CHANGED",
  DIFFERENT_SELECTION: "DIFFERENT_SELECTION",
} as const
export type QuoteReview = (typeof QuoteReview)[keyof typeof QuoteReview]
