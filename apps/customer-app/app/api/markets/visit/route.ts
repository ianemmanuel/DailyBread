import { NextResponse, type NextRequest } from "next/server"

import { envelopeReject } from "@/lib/api/proxy"
import { findMarketCity } from "@/lib/data/markets"
import {
  COOKIE_OPTIONS, LAST_MARKET_COOKIE, isCitySlug, serializeLastMarket,
} from "@/lib/location/cookie"

/*
 * POST /api/markets/visit { citySlug } — "I am in this city now", on this device.
 *
 * Looking at a city is not choosing it, so the account is not told, signed in or not:
 * choosing is /api/account/markets/[slug], and only the customer does that.
 *
 * Called when a customer ARRIVES in a market (only when this device's last market
 * differs, so once per switch, not once per page). The slug is checked against the
 * listed markets, which is also where the cookie's display name comes from: the
 * request never names a city, it only picks one we listed.
 */
export async function POST(req: NextRequest) {
  const payload = (await req.json().catch(() => null)) as { citySlug?: unknown } | null
  if (!isCitySlug(payload?.citySlug)) return envelopeReject(400, "INVALID_CITY", "That is not a city we list.")

  const found = await findMarketCity(payload.citySlug)
  if (!found) return envelopeReject(404, "CITY_NOT_FOUND", "We do not deliver in that city.")

  const res = NextResponse.json({ status: "success", data: null })
  res.cookies.set(
    LAST_MARKET_COOKIE,
    serializeLastMarket({ slug: found.city.slug, name: found.city.name }),
    COOKIE_OPTIONS,
  )
  return res
}
