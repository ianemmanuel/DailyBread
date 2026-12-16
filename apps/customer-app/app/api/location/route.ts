import { NextResponse, type NextRequest } from "next/server"
import type { LocatedPoint } from "@repo/types/customer-app"

import { backendFetch } from "@/lib/api/server"
import { envelopeError, envelopeReject } from "@/lib/api/proxy"
import {
  COOKIE_OPTIONS, DELIVERY_COOKIE, parseDeliveryCookie, serializeDeliveryCookie, withChoice,
} from "@/lib/location/cookie"
import { placeOfLocated } from "@/lib/location/place"

/*
 * POST /api/location — a PIN placed on the location page's map.
 *
 * Asks Geography where the pin falls (`GET /geo/locate`) and records it as the
 * delivery point for the market Geography placed it in, in one round trip. The market key comes from
 * the backend's answer, never from the page: someone on the Nairobi map who
 * drops a pin in Mombasa has chosen a Mombasa delivery point, and the page
 * says so and offers the switch.
 *
 * A point inside no listed market is answered but not stored — there is no
 * market to attach it to, and nothing could ever be delivered there.
 *
 * The answer itself is never stored: geography changes when an admin edits an
 * area, a zone or a restriction, so every read re-resolves it.
 */
export async function POST(req: NextRequest) {
  let payload: { latitude?: unknown; longitude?: unknown }
  try {
    payload = (await req.json()) as typeof payload
  } catch {
    return envelopeReject(400, "INVALID_BODY", "That request could not be read.")
  }

  const latitude = Number(payload.latitude)
  const longitude = Number(payload.longitude)
  if (
    !Number.isFinite(latitude) || Math.abs(latitude) > 90 ||
    !Number.isFinite(longitude) || Math.abs(longitude) > 180
  ) {
    return envelopeReject(400, "INVALID_LOCATION", "That does not look like a valid location.")
  }

  let located: LocatedPoint
  try {
    located = await backendFetch<LocatedPoint>(
      `/api/customer/v1/geo/locate?latitude=${latitude}&longitude=${longitude}`,
      { anonymous: true },
    )
  } catch (err) {
    return envelopeError(err)
  }

  const place = placeOfLocated(located)
  const res = NextResponse.json({ status: "success", data: { place } })
  if (!place.marketSlug) return res

  const label = place.zoneName && place.marketName
    ? `${place.zoneName}, ${place.marketName}`
    /* No named area: never label the point with the bare city name, which
     * would read "we can't deliver to Nairobi" about a city we serve. */
    : `your pinned spot in ${place.marketName ?? "this city"}`

  const cookie = withChoice(
    parseDeliveryCookie(req.cookies.get(DELIVERY_COOKIE)?.value),
    place.marketSlug,
    { mode: "deliver", target: { kind: "pin", latitude, longitude, label } },
  )
  res.cookies.set(DELIVERY_COOKIE, serializeDeliveryCookie(cookie), COOKIE_OPTIONS)
  return res
}
