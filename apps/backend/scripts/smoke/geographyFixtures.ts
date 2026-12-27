import { prisma, type Prisma } from "@repo/db"
import type { MerchantContext } from "@repo/types/backend"
import { permissionsOf } from "@/modules/merchant/access/permissions"

/*
 * Geography fixture rows for the customer and meals smokes (geography slice 10).
 *
 * Since slice 10 every customer surface asks the Go backend's Geography where
 * an outlet trades and what it may do (`/internal/v1/geography/*`), so a smoke
 * that reads a storefront, a feed or a cart needs a MarketplaceArea and an
 * OperationalZone at its outlets' point, and the Go backend running
 * (GO_INTERNAL_URL + INTERNAL_API_SECRET). Those tables are Go-owned: these are
 * fixture rows written with SQL, as the Go tests and the slice-9 outlet smoke
 * do, keyed by the smoke's MARKER and swept by it. No application code writes
 * them (the *-writes.guard tests).
 *
 * Areas never overlap (Geography checks that on its own writes): every smoke
 * builds its world in the same empty stretch of the Pacific and sweeps its own
 * rows, so run them one at a time.
 */

/** Open every day but for its last minute (Go: a day whose open and close are
 *  equal is no window at all). An outlet with no hours is closed. */
export const OPEN_ALL_DAY = (["MONDAY", "TUESDAY", "WEDNESDAY", "THURSDAY", "FRIDAY", "SATURDAY", "SUNDAY"] as const)
  .map((dayOfWeek) => ({ dayOfWeek, openTime: "00:00", closeTime: "23:59" }))

export type Polygon = { type: "Polygon"; coordinates: number[][][] }

/** A rectangle from west to east longitude, south to north latitude. */
export function rect(west: number, east: number, south = -20, north = -19): Polygon {
  return { type: "Polygon", coordinates: [[[west, south], [east, south], [east, north], [west, north], [west, south]]] }
}

export interface ZoneFixture {
  /** Public name (customers see it). */
  publicName: string
  boundary  : Polygon
  ordering? : boolean
  platformDelivery?: boolean
  merchantDelivery?: boolean
  pickup?   : boolean
  mealPlans?: boolean
  /** Activated (true) or still a draft (false). */
  active?   : boolean
}

/**
 * One authorized marketplace area with its zones. `id` and `slug` both carry
 * the marker, so the sweep finds them; the slug is the market's `/city/[slug]`.
 */
export async function insertMarket(input: {
  id        : string
  countryId : string
  publicName: string
  timezone  : string
  boundary  : Polygon
  zones     : ZoneFixture[]
  /** An unauthorized draft (never listed). Default: authorized. */
  draft?    : boolean
}): Promise<{ id: string; slug: string; zoneIds: string[] }> {
  const authorizedAt = input.draft ? null : new Date()
  await prisma.$executeRaw`INSERT INTO "MarketplaceArea" ("id", "countryId", "name", "publicName", "slug", "timezone",
      "boundaries", "outletRegistrationEnabled", "authorizedAt")
    VALUES (${input.id}, ${input.countryId}, ${input.id}, ${input.publicName}, ${input.id}, ${input.timezone},
      ${JSON.stringify(input.boundary)}::jsonb, true, ${authorizedAt})`
  const zoneIds: string[] = []
  for (const [i, z] of input.zones.entries()) {
    const id = `${input.id}-z${i}`
    await prisma.$executeRaw`INSERT INTO "OperationalZone" ("id", "marketplaceAreaId", "name", "publicName", "boundaries",
        "orderingEnabled", "platformDeliveryEnabled", "merchantDeliveryEnabled", "pickupEnabled", "mealPlansEnabled", "activatedAt")
      VALUES (${id}, ${input.id}, ${id}, ${z.publicName}, ${JSON.stringify(z.boundary)}::jsonb,
        ${z.ordering ?? true}, ${z.platformDelivery ?? true}, ${z.merchantDelivery ?? true}, ${z.pickup ?? true},
        ${z.mealPlans ?? true}, ${z.active === false ? null : new Date()})`
    zoneIds.push(id)
  }
  return { id: input.id, slug: input.id, zoneIds }
}

/** An active ordering restriction drawn over `boundary` (its category and
 *  reason are internal and must never reach a customer, decision 16). */
export async function insertOrderingRestriction(id: string, countryId: string, boundary: Polygon): Promise<void> {
  await prisma.$executeRaw`INSERT INTO "GeographicRestriction" ("id", "countryId", "boundaries", "category", "reason",
      "blocksOrdering", "startsAt")
    VALUES (${id}, ${countryId}, ${JSON.stringify(boundary)}::jsonb, 'SECURITY', 'ZZ-INTERNAL-RESTRICTION-REASON',
      true, now() - interval '1 minute')`
}

/** Remove every area (and its zones and restrictions) whose id starts with the
 *  marker. A customer's chosen market and a MARKET admin scope point at
 *  their area with RESTRICT (areas retire, never delete), so the fixture
 *  rows naming these areas go first. */
export async function sweepGeography(marker: string): Promise<void> {
  await prisma.consumerMarket.deleteMany({ where: { marketplaceAreaId: { startsWith: marker } } })
  // A MARKET admin scope names its area with RESTRICT too (slice 13).
  await prisma.adminUserScope.deleteMany({ where: { marketplaceAreaId: { startsWith: marker } } })
  await prisma.heroPromotion.deleteMany({ where: { marketplaceAreaId: { startsWith: marker } } })
  await prisma.$executeRaw`DELETE FROM "GeographicRestriction" WHERE "id" LIKE ${marker + "%"}`
  await prisma.$executeRaw`DELETE FROM "OperationalZone" WHERE "marketplaceAreaId" LIKE ${marker + "%"}`
  await prisma.$executeRaw`DELETE FROM "MarketplaceArea" WHERE "id" LIKE ${marker + "%"}`
}

/** Remove these merchants and what they own. An outlet, a membership and an
 *  add-on end by their lifecycle, never with their merchant (RESTRICT), so they go first;
 *  the rest (profile, listings, menu, discounts) cascades. */
export async function sweepMerchants(where: Prisma.MerchantAccountWhereInput): Promise<void> {
  await prisma.merchantMember.deleteMany({ where: { merchant: where } })
  await prisma.outlet.deleteMany({ where: { merchant: where } })
  // An add-on is held by its merchant and by every choice that is it (RESTRICT).
  await prisma.modifierGroup.deleteMany({ where: { merchant: where } })
  await prisma.addOn.deleteMany({ where: { merchant: where } })
  await prisma.merchantAccount.deleteMany({ where })
}

/** What loadMerchantContext puts on a request, for the merchant this login
 *  founded: its administrator, reaching every outlet. `state` is the caller's. */
export async function founderContext(userId: string, state: string = "ACTIVE"): Promise<MerchantContext> {
  const account = await prisma.merchantAccount.findFirst({
    where : { userId },
    select: { id: true, status: true, countryId: true, merchantTypeId: true, legalBusinessName: true },
  })
  return {
    user       : { id: userId, email: "", isActive: true, isBanned: false, banReason: null, bannedAt: null },
    application: null,
    account    : account && {
      ...account, status: account.status as NonNullable<MerchantContext["account"]>["status"],
      suspensionReason: null, suspendedAt: null, suspensionUntil: null,
    },
    member: { id: null, role: "MERCHANT_ADMIN", permissions: permissionsOf("MERCHANT_ADMIN"), outletScope: "ALL", outletIds: [] },
    state : state as MerchantContext["state"],
  }
}
