import { z } from "zod"
import { askGo, type GoInternalConfig, type GoUnavailableCause } from "@/lib/go/internal"

/*
 * Which outlets a customer may be offered, and whether each takes orders now —
 * decided by the Go backend's Merchant Management (merchant PLAN 4.9) and only
 * copied here. An outlet that may not operate, for whatever reason, is simply
 * not in the answer: there is no reason to show, and no rule to apply.
 *
 * Read-only, for the customer pages Express still serves; it goes with them.
 * FAILS CLOSED (lib/go/internal.ts): no answer is OutletsUnavailableError, never
 * an empty list and never "open".
 */

/** Go refuses more named outlets in one question (`MaxIDs`). */
export const OUTLETS_MAX_BATCH = 200

/** The answer could not be obtained. Never treat it as "none" or "open". */
export class OutletsUnavailableError extends Error {
  readonly reason: GoUnavailableCause
  readonly status?: number
  constructor(reason: GoUnavailableCause, message: string, status?: number) {
    super(message)
    this.name   = "OutletsUnavailableError"
    this.reason = reason
    this.status = status
    Object.setPrototypeOf(this, OutletsUnavailableError.prototype)
  }
}

const day = z.object({
  dayOfWeek: z.string(), openTime: z.string(), closeTime: z.string(), isClosed: z.boolean(),
}).strict()

const offeredOutlet = z.object({
  id        : z.string(),
  merchantId: z.string(),
  /** Where it trades: the market, and its clock. */
  market: z.object({
    id: z.string(), name: z.string(), slug: z.string(), timezone: z.string(), countryId: z.string(),
  }).strict(),
  /** Open now: its schedule, or the merchant's own override of it. */
  acceptingOrders: z.boolean(),
  opensAt        : z.string().nullable(),
  closesAt       : z.string().nullable(),
  /** What it presents to customers: its own profile over its merchant's. */
  profile: z.object({
    displayName        : z.string().nullable(),
    tagline            : z.string().nullable(),
    description        : z.string().nullable(),
    publicEmail        : z.string().nullable(),
    publicPhone        : z.string().nullable(),
    logoStorageKey     : z.string().nullable(),
    coverStorageKey    : z.string().nullable(),
    businessCategoryIds: z.array(z.string()),
    cuisineIds         : z.array(z.string()),
  }).strict(),
  /** Its weekly hours, only when asked for. */
  hours: z.array(day).optional(),
}).strict()

const answer = z.object({ outlets: z.array(offeredOutlet), truncated: z.boolean() }).strict()

export type OfferedOutlet = z.infer<typeof offeredOutlet>
export interface OutletBox { minLatitude: number; maxLatitude: number; minLongitude: number; maxLongitude: number }

/** Exactly one of the three ways to ask. */
export type OutletsQuestion = { at?: Date; hours?: boolean } & (
  | { outletIds: string[] }
  | { market: { id: string; countryId: string } }
  | { box: OutletBox }
)

export interface OutletsClient {
  /** `truncated`: the market or box holds more than one answer carries. */
  offered(question: OutletsQuestion): Promise<{ outlets: OfferedOutlet[]; truncated: boolean }>
}

export function createOutletsClient(config: GoInternalConfig): OutletsClient {
  return {
    offered({ at, ...question }) {
      return askGo(config, OutletsUnavailableError, "Outlet trading", "customer/outlets/trading",
        { ...question, ...(at ? { at: at.toISOString() } : {}) }, answer)
    },
  }
}
