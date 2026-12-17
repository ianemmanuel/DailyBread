import { prisma, type Prisma } from "@repo/db"
import { logger } from "@/lib/pino/logger"
import type { DeliveryEstimate } from "@repo/types/backend"
import { SELLABLE_MEAL_WHERE } from "@/modules/meals"
import {
  boundingBox, distanceTo, effectiveRadiusMeters, estimateDelivery, isOpenAt, type TradingDay,
} from "./customer.discovery"
import {
  deliveryPolicies, pointPolicies, pointPolicy, toOutletGeography, type LatLng,
} from "./customer.geography"
import { sellableOutletWhere } from "./customer.visibility"

/*
 * WHICH OUTLETS a customer may be offered — the ONE answer, for places and
 * meals alike.
 *
 * Places and meals must derive their inventory from the same set of outlets,
 * or the two rows on one page disagree: a dish listed from a kitchen the
 * places row says cannot reach you. So both feeds call this, and neither
 * restates any part of it. Each module keeps its own part:
 *
 *   this module  candidate selection in SQL (sellableOutletWhere, the
 *                caller's filters, a bounding box or the market's country),
 *                the outlet's own delivery radius (re-clamped), open-now;
 *   Geography    (geography slice 10, through customer.geography.ts) where
 *                each outlet trades and whether it may take orders there
 *                (point policy at the outlet's point), and, with a point,
 *                which delivery arrangements it may use to that point
 *                (delivery policy, decision 5).
 *
 * Every candidate that survives the SQL and radius checks is evaluated, in
 * batches of Geography's maximum, BEFORE the callers rank, page and count —
 * evaluating only the visible page would short pages and miscount totals.
 * `Outlet.cityId` decides nothing here (and `Outlet.zoneId` is gone, slice 12).
 *
 * MAX_CANDIDATE_SCAN bounds the in-memory pass honestly; the upgrade when a
 * market outgrows it is PostGIS candidate selection (see the discovery
 * service header).
 */

const log = logger.child({ module: "customer-discovery-service" })

export const MAX_CANDIDATE_SCAN = 2_000

/** How far out to look before the per-outlet radius does the real filtering.
 *  An outlet only appears if the customer is inside ITS radius, so this is a
 *  ceiling on the search, not a promise about range. */
const SEARCH_RADIUS_METERS = 30_000

/** Only what ranking and eligibility read. */
const CANDIDATE_SELECT = {
  id: true, merchantId: true, name: true,
  latitude: true, longitude: true, deliveryRadius: true,
  ratings: true, totalReviews: true, isFeatured: true,
  deliveryFeeMinor: true, minimumOrderMinor: true,
  operatingHours: {
    where : { isActive: true, validFrom: null },
    select: { dayOfWeek: true, openTime: true, closeTime: true, isClosed: true },
  },
  meals: {
    where : SELLABLE_MEAL_WHERE,
    select: { menuItem: { select: { prepTimeMinutes: true } } },
  },
} as const

export type CandidateOutlet = Prisma.OutletGetPayload<{ select: typeof CANDIDATE_SELECT }>

/** A market (MarketplaceArea) as the customer module carries it: Geography's
 *  public identity of the place an outlet trades in, and its clock. */
export interface MarketRef {
  id       : string
  name     : string
  slug     : string
  timezone : string
  countryId: string
}

export interface EligibleMarketOutlet {
  outlet   : CandidateOutlet
  isOpenNow: boolean
  /** Where the outlet trades; its timezone is the outlet's clock. */
  market   : MarketRef
}

export interface EligibleNearbyOutlet extends EligibleMarketOutlet {
  distanceMeters  : number
  eta             : DeliveryEstimate
  /** Geography permits DailyBread couriers for this outlet to this point. */
  platformDelivers: boolean
}

/** Every outlet that sells in the MARKET — no point, so no distance claims.
 *  Candidates are the sellable outlets of the market's country; Geography
 *  says which of them trade in this market and may take orders. */
export async function eligibleMarketOutlets(
  market     : MarketRef,
  outletWhere: Prisma.OutletWhereInput,
  now        : Date,
): Promise<EligibleMarketOutlet[]> {
  const scanned = await scan(
    sellableOutletWhere(now, { AND: [{ merchant: { countryId: market.countryId } }, outletWhere] }),
    "Market browse scan cap hit — this market has outgrown an in-memory pass",
  )
  const policies = await pointPolicies(scanned.map(pointOf), now)
  const eligible: EligibleMarketOutlet[] = []
  scanned.forEach((outlet, i) => {
    const geo = toOutletGeography(policies[i]!)
    if (!geo.sells || geo.market?.id !== market.id) return
    eligible.push({
      outlet,
      market,
      isOpenNow: isOpenAt(outlet.operatingHours as TradingDay[], now, market.timezone),
    })
  })
  return eligible
}

/** Every outlet that can reach this POINT: within its own delivery radius,
 *  and with at least one delivery arrangement Geography permits to the point.
 *  Outlets of any market may qualify; Geography refuses another market's
 *  ground (decision 6) and applies the external switches outside every area. */
export async function eligibleOutletsNear(
  point      : LatLng,
  outletWhere: Prisma.OutletWhereInput,
  now        : Date,
): Promise<EligibleNearbyOutlet[]> {
  const box = boundingBox(point, SEARCH_RADIUS_METERS)
  const scanned = await scan(
    sellableOutletWhere(now, {
      AND: [
        {
          latitude : { gte: box.minLat, lte: box.maxLat },
          longitude: { gte: box.minLng, lte: box.maxLng },
        },
        outletWhere,
      ],
    }),
    "Discovery candidate scan cap hit — this area has outgrown the in-memory distance filter and wants PostGIS",
  )

  /* The outlet's reach is this module's (and, later, Delivery's), not
   * Geography's: applied first, so Geography is asked only about outlets that
   * could reach the point at all. */
  const inReach = scanned
    .map((outlet) => ({ outlet, distanceMeters: distanceTo(point, pointOf(outlet)) }))
    .filter(({ outlet, distanceMeters }) => distanceMeters <= effectiveRadiusMeters(outlet.deliveryRadius))

  const [placed, delivery] = await Promise.all([
    pointPolicies(inReach.map(({ outlet }) => pointOf(outlet)), now),
    deliveryPolicies(point, inReach.map(({ outlet }) => ({ id: outlet.id, ...pointOf(outlet) })), now),
  ])

  const eligible: EligibleNearbyOutlet[] = []
  inReach.forEach(({ outlet, distanceMeters }, i) => {
    const geo = toOutletGeography(placed[i]!)
    const answer = delivery[i]!
    const platform = answer.platformDelivery.allowed
    if (!geo.sells || !geo.market || !(platform || answer.merchantDelivery.allowed)) return
    eligible.push({
      outlet,
      market          : geo.market,
      distanceMeters,
      platformDelivers: platform,
      isOpenNow       : isOpenAt(outlet.operatingHours as TradingDay[], now, geo.market.timezone),
      eta             : estimateDelivery(distanceMeters, slowestPrepTime(outlet.meals)),
    })
  })
  return eligible
}

/** Where ONE outlet trades, if Geography lets it take orders there; null
 *  otherwise (the storefront, a meal and the cart 404 on null). */
export async function sellingMarketOf(outlet: LatLng, now: Date): Promise<MarketRef | null> {
  const geo = toOutletGeography(await pointPolicy(pointOf(outlet), now))
  return geo.sells ? geo.market : null
}

/** The bounded query. */
async function scan(where: Prisma.OutletWhereInput, capHint: string): Promise<CandidateOutlet[]> {
  const candidates = await prisma.outlet.findMany({
    where,
    select: CANDIDATE_SELECT,
    take  : MAX_CANDIDATE_SCAN + 1,
  })
  if (candidates.length > MAX_CANDIDATE_SCAN) {
    log.warn({ count: candidates.length }, capHint)
  }
  return candidates.slice(0, MAX_CANDIDATE_SCAN)
}

function pointOf(o: LatLng): LatLng {
  return { latitude: o.latitude, longitude: o.longitude }
}

/** The slowest dish decides the ticket — a ticket is ready when its last item
 *  is, which is why MenuItem carries a per-dish prep time at all. */
function slowestPrepTime(meals: ReadonlyArray<{ menuItem: { prepTimeMinutes: number | null } }>): number | null {
  let slowest: number | null = null
  for (const meal of meals) {
    const minutes = meal.menuItem.prepTimeMinutes
    if (minutes != null && (slowest === null || minutes > slowest)) slowest = minutes
  }
  return slowest
}
