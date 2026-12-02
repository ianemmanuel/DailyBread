import { prisma } from "@repo/db"
import type { OutletClock } from "../lib/pricing/offers"

/**
 * Every live outlet of these merchants, with the timezone its daily offer
 * windows are read on — the outlet's CITY's timezone (City.timezone is
 * required, so it is always knowable). Keyed by merchant.
 *
 * Two small reads, never one per outlet: Outlet.cityId is a plain column with
 * no relation to join through.
 */
export async function loadOutletClocks(merchantIds: readonly string[]): Promise<Map<string, OutletClock[]>> {
  const byMerchant = new Map<string, OutletClock[]>()
  if (merchantIds.length === 0) return byMerchant

  const outlets = await prisma.outlet.findMany({
    where : { merchantId: { in: [...new Set(merchantIds)] }, deletedAt: null },
    select: { id: true, merchantId: true, cityId: true },
  })
  const cities = await prisma.city.findMany({
    where : { id: { in: [...new Set(outlets.map((o) => o.cityId))] } },
    select: { id: true, timezone: true },
  })
  const zoneByCity = new Map(cities.map((c) => [c.id, c.timezone]))

  for (const outlet of outlets) {
    const timeZone = zoneByCity.get(outlet.cityId)
    if (!timeZone) continue // a city that cannot say its time cannot open a window
    const list = byMerchant.get(outlet.merchantId) ?? []
    list.push({ id: outlet.id, timeZone })
    byMerchant.set(outlet.merchantId, list)
  }
  return byMerchant
}
