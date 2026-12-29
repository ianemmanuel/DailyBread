import type { DiscountType, DayOfWeek } from "@repo/db"
import { deriveDiscountState, isWithinWindow } from "@/lib/pricing/discount"

/*
 * Whether an offer applies now, at an outlet: what the pages where offers are
 * written say about one. Pure: offers are handed in, nothing is read. Which offer
 * prices an item, and what it takes off, is the Go backend's alone (its
 * internal/modules/promotions); testdata/cases.json holds the two to the same
 * answer.
 */

/** The subset of a Discount row the evaluator reads. */
export interface OfferRow {
  id              : string
  name            : string
  type            : DiscountType
  percentBps      : number | null
  amountMinor     : number | null
  minSubtotalMinor: number | null
  appliesToAllOutlets: boolean
  appliesToAllItems  : boolean
  startsAt   : Date
  endsAt     : Date | null
  daysOfWeek : DayOfWeek[]
  startTime  : string | null
  endTime    : string | null
  isPaused   : boolean
  suspendedAt: Date | null
  budgetMinor    : number | null
  spentMinor     : number
  maxRedemptions : number | null
  redemptionCount: number
  outlets: Array<{ outletId: string }>
  items  : Array<{ menuItemId: string }>
}

/** An outlet and the IANA timezone of its city — what a daily window is
 *  evaluated against. */
export interface OutletClock {
  id      : string
  timeZone: string
}

/**
 * Whether an offer is taking money off, this minute, at this outlet.
 *
 * Three separate questions, and conflating the first two is how a happy-hour
 * offer gets reported as expired at three in the afternoon:
 *   - LIFECYCLE: started, not ended, not paused or suspended, not exhausted,
 *     and the merchant's storefront is live;
 *   - WINDOW: its days and "HH:mm" hours, read on the OUTLET's clock — never
 *     the server's, which is wrong by the offset between the two;
 *   - TARGETING: all outlets, or this one.
 */
export function offerAppliesNow(
  offer       : OfferRow,
  outletId    : string,
  merchantIsLive: boolean,
  now         : Date,
  /** The OUTLET's IANA timezone (its City.timezone). */
  timeZone    : string,
): boolean {
  if (deriveDiscountState(offer, now, merchantIsLive) !== "RUNNING") return false
  if (!isWithinWindow(offer, now, timeZone)) return false
  if (!offer.appliesToAllOutlets && !offer.outlets.some((o) => o.outletId === outletId)) return false
  return true
}

/** Whether an offer applies right now at ANY outlet it targets — for a view of
 *  the offer itself (a list, not a price), where the answer can differ by
 *  outlet. Each outlet is judged on its own clock. */
export function offerAppliesAtAnyOutlet(
  offer       : OfferRow,
  outlets     : readonly OutletClock[],
  merchantIsLive: boolean,
  now         : Date,
): boolean {
  return outlets.some((o) => offerAppliesNow(offer, o.id, merchantIsLive, now, o.timeZone))
}
