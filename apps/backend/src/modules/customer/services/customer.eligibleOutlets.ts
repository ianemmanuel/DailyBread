import { prisma, type Prisma } from "@repo/db"
import { askOutlets, type OfferedOutlet } from "@/lib/outlets"
import type { DeliveryEstimate } from "@repo/types/backend"
import { SELLABLE_MEAL_WHERE } from "@/modules/meals"
import { boundingBox, distanceTo, effectiveRadiusMeters, estimateDelivery } from "./customer.discovery"
import { deliveryPolicies, type LatLng } from "./customer.geography"

/*
 * WHICH OUTLETS a customer may be offered — the ONE answer, for places, meals,
 * the storefront and the cart alike.
 *
 * Places and meals must derive their inventory from the same set of outlets,
 * or the two rows on one page disagree: a dish listed from a kitchen the
 * places row says cannot reach you. So both feeds call this, and neither
 * restates any part of it. Each part has one owner:
 *
 *   Merchant Management (the Go backend, lib/outlets) which outlets may trade,
 *                where, whether each is open now, and the profile it presents;
 *   Geography    with a point, which delivery arrangements an outlet may use to
 *                that point (delivery policy, decision 5);
 *   this module  the caller's filters, and the outlet's own delivery radius
 *                (re-clamped).
 *
 * Nothing here decides why an outlet is offered or not. An outlet Go left out
 * does not exist for a customer. One that is offered but closed (its hours, or
 * its merchant closed it by hand) is shown as closed.
 *
 * Every candidate is evaluated BEFORE the callers rank, page and count.
 */

/** How far out to look before the per-outlet radius does the real filtering.
 *  An outlet only appears if the customer is inside ITS radius, so this is a
 *  ceiling on the search, not a promise about range. */
const SEARCH_RADIUS_METERS = 30_000

/** Only what ranking and reach read. */
const CANDIDATE_SELECT = {
  id: true, merchantId: true, name: true,
  latitude: true, longitude: true, deliveryRadius: true,
  ratings: true, totalReviews: true, isFeatured: true,
  deliveryFeeMinor: true, minimumOrderMinor: true,
  meals: {
    where : SELLABLE_MEAL_WHERE,
    select: { menuItem: { select: { prepTimeMinutes: true } } },
  },
} as const

export type CandidateOutlet = Prisma.OutletGetPayload<{ select: typeof CANDIDATE_SELECT }>

/** A market (MarketplaceArea) as the customer module carries it: Geography's
 *  public identity of the place an outlet trades in, and its clock. */
export type MarketRef = OfferedOutlet["market"]

/** The caller's filters, given what Go says each outlet presents (a search by
 *  name or cuisine reads the profile customers see, not the stored rows). */
export type OutletFilter = (offered: readonly OfferedOutlet[]) => Prisma.OutletWhereInput

const everything: OutletFilter = () => ({})

export interface EligibleMarketOutlet {
  outlet   : CandidateOutlet
  isOpenNow: boolean
  /** Where the outlet trades; its timezone is the outlet's clock. */
  market   : MarketRef
  profile  : OfferedOutlet["profile"]
}

export interface EligibleNearbyOutlet extends EligibleMarketOutlet {
  distanceMeters  : number
  eta             : DeliveryEstimate
  /** Geography permits DailyBread couriers for this outlet to this point. */
  platformDelivers: boolean
}

/** ONE outlet with its weekly hours; null when a customer may not be offered it
 *  (the storefront, a meal and the cart 404 on null). */
export async function offeredOutlet(outletId: string, now: Date): Promise<OfferedOutlet | null> {
  return (await askOutlets({ outletIds: [outletId], hours: true, at: now }))[0] ?? null
}

/** Every outlet that sells in the MARKET — no point, so no distance claims. */
export async function eligibleMarketOutlets(
  market: { id: string; countryId: string },
  filter: OutletFilter,
  now   : Date,
): Promise<EligibleMarketOutlet[]> {
  const offered = await askOutlets({ market: { id: market.id, countryId: market.countryId }, at: now })
  return (await matching(offered, filter)).map(({ outlet, offer }) => eligible(outlet, offer))
}

/** Every outlet that can reach this POINT: within its own delivery radius,
 *  and with at least one delivery arrangement Geography permits to the point.
 *  Outlets of any market may qualify; Geography refuses another market's
 *  ground (decision 6) and applies the external switches outside every area. */
export async function eligibleOutletsNear(point: LatLng, filter: OutletFilter, now: Date): Promise<EligibleNearbyOutlet[]> {
  const box = boundingBox(point, SEARCH_RADIUS_METERS)
  return reaching(point, await askOutlets({
    box: { minLatitude: box.minLat, maxLatitude: box.maxLat, minLongitude: box.minLng, maxLongitude: box.maxLng }, at: now,
  }), filter, now)
}

/** Of these offered outlets, those that can reach the point. */
export async function reaching(
  point: LatLng, offered: readonly OfferedOutlet[], filter: OutletFilter = everything, now: Date = new Date(),
): Promise<EligibleNearbyOutlet[]> {
  /* The outlet's reach is this module's (and, later, Delivery's), not
   * Geography's: applied first, so Geography is asked only about outlets that
   * could reach the point at all. */
  const inReach = (await matching(offered, filter))
    .map((m) => ({ ...m, distanceMeters: distanceTo(point, m.outlet) }))
    .filter(({ outlet, distanceMeters }) => distanceMeters <= effectiveRadiusMeters(outlet.deliveryRadius))

  const delivery = await deliveryPolicies(point, inReach.map(({ outlet }) => outlet), now)

  return inReach.flatMap(({ outlet, offer, distanceMeters }, i) => {
    const answer = delivery[i]!
    const platform = answer.platformDelivery.allowed
    if (!platform && !answer.merchantDelivery.allowed) return []
    return [{
      ...eligible(outlet, offer),
      distanceMeters,
      platformDelivers: platform,
      eta             : estimateDelivery(distanceMeters, slowestPrepTime(outlet.meals)),
    }]
  })
}

function eligible(outlet: CandidateOutlet, offer: OfferedOutlet): EligibleMarketOutlet {
  return { outlet, market: offer.market, isOpenNow: offer.acceptingOrders, profile: offer.profile }
}

/** The rows of the offered outlets that pass the caller's filters. */
async function matching(
  offered: readonly OfferedOutlet[], filter: OutletFilter,
): Promise<Array<{ outlet: CandidateOutlet; offer: OfferedOutlet }>> {
  if (offered.length === 0) return []
  const byId = new Map(offered.map((o) => [o.id, o]))
  const rows = await prisma.outlet.findMany({
    where  : { AND: [{ id: { in: [...byId.keys()] } }, filter(offered)] },
    select : CANDIDATE_SELECT,
    orderBy: { id: "asc" },
  })
  return rows.map((outlet) => ({ outlet, offer: byId.get(outlet.id)! }))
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
