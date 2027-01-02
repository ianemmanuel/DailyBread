import { NextResponse, type NextRequest } from "next/server"

import { envelopeError } from "@/lib/api/proxy"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import { COOKIE_OPTIONS, DELIVERY_COOKIE, LAST_MARKET_COOKIE } from "@/lib/location/cookie"

/*
 * POST /api/account/close — close the caller's own account, for good, and forget on
 * this device where they ordered from.
 *
 * Whose account comes from the token. That it was confirmed, and proved recently
 * enough that it is them, is the backend's to check. An account that is closed
 * already is what was asked for: a second press, or an answer that got lost.
 */
export async function POST(req: NextRequest) {
  const body = (await req.json().catch(() => null)) as { acknowledged?: unknown } | null
  try {
    await backendFetch("/api/customer/v1/me/close", {
      method: "POST",
      body  : JSON.stringify({ acknowledged: body?.acknowledged === true }),
    })
  } catch (err) {
    if (!(err instanceof BackendApiError && err.code === "CUSTOMER_DELETED")) return envelopeError(err)
  }
  const res = NextResponse.json({ status: "success", data: { closed: true } })
  for (const name of [DELIVERY_COOKIE, LAST_MARKET_COOKIE]) {
    res.cookies.set(name, "", { ...COOKIE_OPTIONS, maxAge: 0 })
  }
  return res
}
