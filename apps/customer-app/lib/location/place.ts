import type { LocatedPoint, Market, Serviceability, ServiceabilityStatus } from "@repo/types/customer-app"

/*
 * A point, as the storefront shows it: the market (city page) it falls in and
 * Geography's destination policy there.
 *
 * Built on the server from the backend's own answers — `GET /geo/locate` for a
 * pin, an address's `serviceability` for a saved address — and never derived
 * here: the status is copied, and the market slug of an address is looked up
 * in the listed markets by the id the backend returned (principle 1). It is
 * geographic context, not a delivery promise: whether a kitchen reaches the
 * point is the feed's answer.
 */
export interface PointPlace {
  /** ELIGIBLE, Geography's strongest reason, or OUTSIDE_MARKETPLACE_AREA. */
  status    : ServiceabilityStatus
  isEligible: boolean
  /** The LISTED market holding the point (its `/city/[slug]` page); null when
   *  none does. */
  marketId  : string | null
  marketSlug: string | null
  marketName: string | null
  /** The active zone's public name, for orientation. */
  zoneName  : string | null
}

/** From `GET /api/customer/v1/geo/locate`. */
export function placeOfLocated(located: LocatedPoint): PointPlace {
  const { market, zone, destination } = located
  if (!market || !destination) {
    return {
      status: "OUTSIDE_MARKETPLACE_AREA", isEligible: false,
      marketId: null, marketSlug: null, marketName: null, zoneName: null,
    }
  }
  return {
    status    : destination.allowed ? "ELIGIBLE" : destination.reasons[0] ?? "OUTSIDE_MARKETPLACE_AREA",
    isEligible: destination.allowed,
    marketId  : market.id,
    marketSlug: market.slug,
    marketName: market.name,
    zoneName  : zone?.name ?? null,
  }
}

/** From a saved address's serviceability, with its market's slug from the
 *  listed markets (an unlisted market has no page to link). */
export function placeOfAddress(serviceability: Serviceability, markets: readonly Market[]): PointPlace {
  const city = serviceability.marketplaceAreaId
    ? markets.flatMap((m) => m.cities).find((c) => c.id === serviceability.marketplaceAreaId) ?? null
    : null
  return {
    status    : serviceability.status,
    isEligible: serviceability.isEligible,
    marketId  : city?.id ?? null,
    marketSlug: city?.slug ?? null,
    marketName: city?.name ?? serviceability.marketName,
    zoneName  : serviceability.zoneName,
  }
}
