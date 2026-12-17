import { prisma } from "@repo/db"
import { geography, GeographyUnavailableError, GEOGRAPHY_MAX_BATCH } from "@/lib/geography"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import type { OutletClock } from "../lib/pricing/offers"

const log = logger.child({ module: "outlet-clocks" })

/**
 * Every live outlet of these merchants, with the timezone its daily offer
 * windows are read on: the timezone of the MarketplaceArea the outlet's own
 * point is in, as Geography (the Go backend) places it (point policy,
 * Go ADR-0003 §2.4). A City has no timezone and is never consulted. Keyed by
 * merchant.
 *
 * An outlet outside every authorized area has no market and so no clock: it is
 * left out, exactly as an outlet whose city had no timezone used to be.
 *
 * One read of the outlets, then Geography in batches of GEOGRAPHY_MAX_BATCH,
 * never one call per outlet.
 *
 * FAILS CLOSED: Geography unavailable is 503 GEOGRAPHY_UNAVAILABLE. No cached
 * or City-derived fallback is invented; a clock that cannot be known must not
 * decide when an offer is live.
 */
export async function loadOutletClocks(merchantIds: readonly string[]): Promise<Map<string, OutletClock[]>> {
  const byMerchant = new Map<string, OutletClock[]>()
  if (merchantIds.length === 0) return byMerchant

  const outlets = await prisma.outlet.findMany({
    where : { merchantId: { in: [...new Set(merchantIds)] }, deletedAt: null },
    select: { id: true, merchantId: true, latitude: true, longitude: true },
  })
  if (outlets.length === 0) return byMerchant

  const zones: (string | null)[] = []
  try {
    for (let i = 0; i < outlets.length; i += GEOGRAPHY_MAX_BATCH) {
      const batch = outlets.slice(i, i + GEOGRAPHY_MAX_BATCH)
      const results = await geography.pointPolicy({
        points: batch.map((o) => ({ latitude: o.latitude, longitude: o.longitude })),
      })
      if (results.length !== batch.length) {
        throw new GeographyUnavailableError("MALFORMED_RESPONSE", "point-policy answered a different number of results than points")
      }
      for (const r of results) zones.push(r.placement.timezone)
    }
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      log.warn({ reason: err.reason, status: err.status }, "Geography unavailable for outlet clocks")
      throw new ApiError(503, "We can't check locations right now. Please try again in a moment.", "GEOGRAPHY_UNAVAILABLE")
    }
    throw err
  }

  outlets.forEach((outlet, i) => {
    const timeZone = zones[i]
    if (!timeZone) return // outside every authorized area: no market, no clock
    const list = byMerchant.get(outlet.merchantId) ?? []
    list.push({ id: outlet.id, timeZone })
    byMerchant.set(outlet.merchantId, list)
  })
  return byMerchant
}
