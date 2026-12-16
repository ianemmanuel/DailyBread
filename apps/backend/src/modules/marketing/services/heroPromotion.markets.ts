import { ApiError } from "@/errors/ApiError"
import { geography, GeographyUnavailableError, type GeographyListedMarket } from "@/lib/geography"
import { UUID_RE } from "@/constants/system"
import { logger } from "@/lib/pino/logger"

/*
 * The markets a MARKET-scoped hero promotion may name — read from Geography,
 * never from MarketplaceArea directly (Geography owns it; Go ADR-0003 §15).
 *
 * Identity and catalogue only: which markets are listed, their id, slug,
 * public name and country. Marketing evaluates no geography. A market is
 * targetable when Geography lists it (the same set customers browse), so a
 * promotion is never aimed at a market no visitor can open.
 *
 * Fails closed: an unreachable Geography is 503 GEOGRAPHY_UNAVAILABLE, never
 * "no markets" (bug class 4) and never a write without a verified market.
 */

const log = logger.child({ module: "marketing-markets" })

export const GEOGRAPHY_UNAVAILABLE_MESSAGE =
  "Markets can't be checked right now. Please try again in a moment."

export type PromotableMarket = GeographyListedMarket

export async function listedMarkets(): Promise<PromotableMarket[]> {
  try {
    return await geography.markets()
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      log.warn({ reason: err.reason, status: err.status }, "Geography unavailable")
      throw new ApiError(503, GEOGRAPHY_UNAVAILABLE_MESSAGE, "GEOGRAPHY_UNAVAILABLE")
    }
    throw err
  }
}

/** A listed market by id (uuid) or slug, or 404 MARKET_NOT_FOUND. */
export async function findListedMarket(ref: string): Promise<PromotableMarket> {
  const markets = await listedMarkets()
  const byId = UUID_RE.test(ref)
  const market = markets.find((m) => (byId ? m.id === ref : m.slug === ref))
  if (!market) throw new ApiError(404, "Market not found", "MARKET_NOT_FOUND")
  return market
}
