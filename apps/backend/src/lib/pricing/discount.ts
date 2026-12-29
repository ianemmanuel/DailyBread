/*
 * Where an offer is in its life. Pure — no I/O, no Prisma — for the pages where a
 * merchant writes its offers and the ERP reviews them.
 *
 * What an offer takes off a price, and which one wins, is the Go backend's alone
 * (its internal/modules/promotions). It answers the two questions below too, and
 * both are held to one file of cases (modules/meals/lib/pricing/testdata/cases.json,
 * the same file there): change them together.
 *
 *   LIFECYCLE  — is this offer alive at all?   deriveDiscountState()
 *   WINDOW     — does it apply this minute?    isWithinWindow()
 *
 * A 5-to-7pm offer is RUNNING all week and outside its window most of it.
 */

import { localClock, parseHhMm } from "@/lib/time/localClock"
import type { DayOfWeek } from "@repo/db"

// ─── Platform guardrails ──────────────────────────────────────────────────────

/*
 * A ceiling, not a business rule. Merchants self-serve discounts on every
 * platform worth copying — Uber Eats, DoorDash and Bolt Food all let an offer
 * go live without an approval queue — and what the platform actually controls
 * is the maximum and the ability to stop one. Commercial policy rather than a
 * legal fact, so unlike tax this is a platform constant; it moves to per-country
 * config the first time a market genuinely needs its own number.
 */
export const MAX_DISCOUNT_BPS = 5_000

/** An offer nobody can reach is a mistake, not a strategy. */
export const MAX_DISCOUNT_DURATION_DAYS = 365

// ─── Lifecycle ────────────────────────────────────────────────────────────────

export type DiscountState =
  /** An admin stopped it. Listed first because it is the only state the merchant
   *  cannot resolve alone, so it is the most useful thing to tell them. */
  | "SUSPENDED"
  /** The merchant stopped it themselves. */
  | "PAUSED"
  /** Past its end date. */
  | "EXPIRED"
  /** Budget or redemption cap reached. */
  | "EXHAUSTED"
  /** Start date is still ahead. */
  | "SCHEDULED"
  /** Started, but the storefront is not published, so no customer can reach it.
   *  A merchant is deliberately allowed to build a launch promotion during
   *  onboarding; this is what that looks like until they go live. */
  | "AWAITING_GO_LIVE"
  /** Alive. Whether it applies to a given basket at a given minute is a
   *  separate question — see isWithinWindow and matchesLine. */
  | "RUNNING"

export interface DiscountLifecycleInput {
  isPaused       : boolean
  suspendedAt    : Date | null
  startsAt       : Date
  endsAt         : Date | null
  budgetMinor    : number | null
  spentMinor     : number
  maxRedemptions : number | null
  redemptionCount: number
}

/**
 * The one place an offer's lifecycle is decided.
 *
 * Derived rather than stored, the same choice payoutReviewState and
 * MerchantLifecycleState make: every input here is already on the row or on the
 * clock, so a status column could only ever be a second answer that drifts, and
 * it would need a cron job to keep even approximately true.
 *
 * Order is by what is most useful to say, not by severity. A suspended offer
 * that has also expired is reported as suspended, because that is the part the
 * merchant cannot fix by making a new one.
 */
export function deriveDiscountState(
  discount    : DiscountLifecycleInput,
  now         : Date,
  merchantIsLive: boolean,
): DiscountState {
  if (discount.suspendedAt) return "SUSPENDED"
  if (discount.isPaused) return "PAUSED"

  if (discount.endsAt && discount.endsAt.getTime() <= now.getTime()) return "EXPIRED"

  if (isExhausted(discount)) return "EXHAUSTED"

  // Before the start date this is SCHEDULED whether or not the merchant is live —
  // it has not begun, which is the more accurate thing to say.
  if (discount.startsAt.getTime() > now.getTime()) return "SCHEDULED"

  if (!merchantIsLive) return "AWAITING_GO_LIVE"

  return "RUNNING"
}

export function isExhausted(discount: Pick<
  DiscountLifecycleInput,
  "budgetMinor" | "spentMinor" | "maxRedemptions" | "redemptionCount"
>): boolean {
  if (discount.budgetMinor != null && discount.spentMinor >= discount.budgetMinor) return true
  if (discount.maxRedemptions != null && discount.redemptionCount >= discount.maxRedemptions) return true
  return false
}

/** Only a RUNNING offer can ever come off a basket. Everything else is either
 *  not yet, no longer, or deliberately stopped. */
export function isRedeemable(state: DiscountState): boolean {
  return state === "RUNNING"
}

// ─── Window ───────────────────────────────────────────────────────────────────

const DAY_ORDER: DayOfWeek[] = [
  "SUNDAY", "MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY",
]

export interface DiscountWindow {
  /** Empty means no day restriction. Unlike the targeting flags, an absent day
   *  filter is a real and common answer — there is no offer that runs on no
   *  days — so emptiness is not ambiguous here. */
  daysOfWeek: DayOfWeek[]
  /** "17:00". Null means all day. */
  startTime : string | null
  endTime   : string | null
}

/**
 * Whether a happy-hour window is open at this moment.
 *
 * An overnight window is valid and deliberately supported: 22:00 to 02:00 is a
 * normal late-night offer, and the same leniency the operating-hours validator
 * applies for a kitchen that closes after midnight. When a window wraps, the
 * DAY is matched against the day the window opened, so a Friday 22:00–02:00
 * offer still applies at 01:00 on Saturday.
 */
export function isWithinWindow(
  window  : DiscountWindow,
  now     : Date,
  /*
   * The OUTLET's timezone, as an IANA name (City.timezone).
   *
   * Optional only so the existing merchant- and admin-facing callers keep their
   * current behaviour unchanged; every caller that decides what a CUSTOMER is
   * charged passes it, and should. Omitting it evaluates the window against
   * the server's own clock, which is correct only when the server sits in the
   * same zone as the outlet — see lib/time/localClock.ts.
   */
  timeZone?: string | null,
): boolean {
  const clock = localClock(now, timeZone)
  const minutes = clock.minutes
  const today = DAY_ORDER[clock.dayIndex]!

  const open = window.startTime ? parseHhMm(window.startTime) : null
  const close = window.endTime ? parseHhMm(window.endTime) : null

  // No time restriction: the day list alone decides.
  if (open === null || close === null) {
    return matchesDay(window.daysOfWeek, today)
  }

  if (open < close) {
    return matchesDay(window.daysOfWeek, today) && minutes >= open && minutes < close
  }

  /*
   * Wrapping window. Before the close time we are in YESTERDAY's session, so
   * that is the day that has to match — otherwise a Friday-only late offer
   * would blink off at midnight, which is precisely when it is wanted.
   */
  if (minutes < close) {
    const yesterday = DAY_ORDER[(clock.dayIndex + 6) % 7]!
    return matchesDay(window.daysOfWeek, yesterday)
  }
  return matchesDay(window.daysOfWeek, today) && minutes >= open
}

function matchesDay(days: DayOfWeek[], day: DayOfWeek): boolean {
  return days.length === 0 || days.includes(day)
}

/** Re-exported rather than redefined: the operating-hours reader and this
 *  window reader must agree on what "17:00" means, and two regexes eventually
 *  would not. */
export { parseHhMm }
