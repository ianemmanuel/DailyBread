import type { Serviceability, ServiceabilityStatus } from "@repo/types/backend"
import {
  geography, GeographyUnavailableError, GEOGRAPHY_MAX_BATCH,
  type DeliveryPolicyResult, type GeographyListedMarket, type GeographyMarket, type PointPolicyResult,
} from "@/lib/geography"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"

/*
 * The customer module's ONE way to Geography (geography slice 10).
 *
 * Geography (the Go backend) owns markets, areas, zones, restrictions and every
 * geographic rule (Go ADR-0003 §5, decision 12). This module owns the customer
 * workflows that need its answers — discovery, storefront, cart, the address
 * book — and composes those answers with its own responsibilities (candidate
 * selection, the outlet's radius, ranking, paging, address persistence). It
 * never re-derives a geographic rule: reasons are Geography's, copied.
 *
 *   pointPolicies     Geography's point policy, for an outlet's own point
 *                     (may it sell at all: `ordering`) or a customer's pin
 *                     (its market and destination eligibility).
 *   deliveryPolicies  one destination against outlets: which arrangements
 *                     Geography permits for each (decision 5).
 *   marketBySlug      one listed market, for city-wide browsing.
 *   listedMarkets     every listed market: what the customer's chosen markets
 *                     (ConsumerMarket) and an address's market are keyed by.
 *
 * BATCHED: Go answers at most GEOGRAPHY_MAX_BATCH points per call, so a list is
 * sent in chunks of that size (in parallel), never one call per outlet, and
 * every candidate that can affect a result is evaluated before anything is
 * ranked, paged or counted.
 *
 * FAILS CLOSED: Geography unavailable is 503 GEOGRAPHY_UNAVAILABLE, never an
 * empty feed and never "allowed" (Go ADR-0003 §6).
 */

const log = logger.child({ module: "customer-geography" })

export const GEOGRAPHY_UNAVAILABLE_MESSAGE = "We can't check locations right now. Please try again in a moment."

export interface LatLng { latitude: number; longitude: number }

/** Run a Geography call; unavailable becomes the 503 every customer route answers. */
async function ask<T>(what: string, call: () => Promise<T>): Promise<T> {
  try {
    return await call()
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      log.warn({ what, reason: err.reason, status: err.status }, "Geography unavailable")
      throw new ApiError(503, GEOGRAPHY_UNAVAILABLE_MESSAGE, "GEOGRAPHY_UNAVAILABLE")
    }
    throw err
  }
}

/** Split into Geography-sized batches. */
export function chunks<T>(items: readonly T[], size = GEOGRAPHY_MAX_BATCH): T[][] {
  const out: T[][] = []
  for (let i = 0; i < items.length; i += size) out.push(items.slice(i, i + size))
  return out
}

/** Point policy for every point, in input order. An empty list asks nothing. */
export async function pointPolicies(points: readonly LatLng[], at?: Date): Promise<PointPolicyResult[]> {
  if (points.length === 0) return []
  const answers = await Promise.all(chunks(points).map((batch) =>
    ask("point-policy", () => geography.pointPolicy({ points: batch.map(toPoint), at }))))
  return answers.flat()
}

/** Delivery policy of `destination` for every outlet, in input order. */
export async function deliveryPolicies(
  destination: LatLng,
  outlets    : ReadonlyArray<{ id: string } & LatLng>,
  at?        : Date,
): Promise<DeliveryPolicyResult[]> {
  if (outlets.length === 0) return []
  const answers = await Promise.all(chunks(outlets).map((batch) =>
    ask("delivery-policy", () => geography.deliveryPolicy({
      destination: toPoint(destination),
      outlets    : batch.map((o) => ({ ref: o.id, point: toPoint(o) })),
      at,
    }))))
  return answers.flat()
}

/** The listed market with this slug, or null. */
export function marketBySlug(slug: string): Promise<GeographyMarket | null> {
  return ask("market", () => geography.market({ slug }))
}

/** Every listed market (a MarketplaceArea customers browse), read on every
 *  call: a market switched off disappears from "Your cities" when it is. */
export function listedMarkets(): Promise<GeographyListedMarket[]> {
  return ask("markets", () => geography.markets())
}

/** One pin's point policy. */
export async function pointPolicy(point: LatLng, at?: Date): Promise<PointPolicyResult> {
  return (await pointPolicies([point], at))[0]!
}

/**
 * A pin's serviceability: Geography's answer, composed — never decided here.
 * ELIGIBLE, Geography's strongest destination reason, or
 * OUTSIDE_MARKETPLACE_AREA where no authorized area holds the pin (Geography
 * gives no destination decision there). The zone is named only when active (a
 * draft zone's name is internal). The Go session builds the same object
 * (customer/internal/session describe); `task session-diff` holds them equal.
 */
export function toServiceability(r: PointPolicyResult): Serviceability {
  const d = r.destinationEligibility
  const p = r.placement
  if (!d || !p.marketplaceAreaId) {
    return {
      status: "OUTSIDE_MARKETPLACE_AREA", isEligible: false,
      marketplaceAreaId: null, marketName: null, zoneName: null, countryId: null,
    }
  }
  return {
    status           : d.allowed ? "ELIGIBLE" : (d.reasons[0] as ServiceabilityStatus),
    isEligible       : d.allowed,
    marketplaceAreaId: p.marketplaceAreaId,
    marketName       : p.areaPublicName,
    zoneName         : p.operationalZoneId && p.zoneState === "ACTIVE" ? p.zonePublicName : null,
    countryId        : p.countryId,
  }
}

/** Where an outlet trades, from its own point: the market it sells in, its
 *  clock, and whether Geography lets it take orders there at all. */
export interface OutletGeography {
  sells    : boolean
  market   : { id: string; name: string; slug: string; timezone: string; countryId: string } | null
}

export function toOutletGeography(r: PointPolicyResult): OutletGeography {
  const p = r.placement
  const market = p.marketplaceAreaId && p.areaPublicName && p.areaSlug && p.timezone && p.countryId
    ? { id: p.marketplaceAreaId, name: p.areaPublicName, slug: p.areaSlug, timezone: p.timezone, countryId: p.countryId }
    : null
  return { sells: market !== null && r.capabilities.ordering.effective, market }
}

function toPoint(p: LatLng): LatLng {
  return { latitude: p.latitude, longitude: p.longitude }
}
