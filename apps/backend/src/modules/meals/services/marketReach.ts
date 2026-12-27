import { prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { geography, GeographyUnavailableError } from "@/lib/geography"
import { keepInMarkets, outletPoint } from "@/lib/geography/marketScope"
import type { MarketReach } from "../lib/outletScope"

/*
 * A MARKET admin's outlets (Go ADR-0003 §18, slice 13 decision 3): every
 * outlet of the market's country whose point Geography places in the admin's
 * area. Resolved once per request, BEFORE any query that pages or counts, so
 * a page and its total count the same ground. Express runs no spatial rule.
 *
 * undefined for every other tier (their rule needs no outlet list). Geography
 * unavailable is a 503 GEOGRAPHY_UNAVAILABLE, never "everything".
 */
export async function resolveMarketReach(scope: AdminScopeContext): Promise<MarketReach | undefined> {
  if (scope.tier !== "MARKET") return undefined
  if (!scope.marketCountryId || scope.marketplaceAreaIds.length === 0) return { outletIds: [] }
  const outlets = await prisma.outlet.findMany({
    where : { merchant: { countryId: scope.marketCountryId } },
    select: { id: true, latitude: true, longitude: true },
  })
  try {
    const kept = await keepInMarkets(geography, outlets, outletPoint, scope.marketplaceAreaIds)
    return { outletIds: kept.map((o) => o.id) }
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      throw new ApiError(503, "Market placement is unavailable right now", "GEOGRAPHY_UNAVAILABLE")
    }
    throw err
  }
}
