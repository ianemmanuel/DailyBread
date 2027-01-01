import { NextResponse, type NextRequest } from "next/server"
import type { CustomerAddress } from "@repo/types/customer-app"

import { backendFetch } from "@/lib/api/server"
import { envelopeError, proxyBackendCall } from "@/lib/api/proxy"
import {
  COOKIE_OPTIONS, DELIVERY_COOKIE, parseDeliveryCookie, serializeDeliveryCookie, withoutAddress,
} from "@/lib/location/cookie"

type Params = { params: Promise<{ addressId: string }> }

/*
 * PUT /api/account/addresses/:id — change an address: the whole of it as it is to be,
 * and the version it was opened at (`expectedUpdatedAt`), which the backend refuses
 * when it is not the latest. Field by field, never a spread; which address is the
 * default of its city is not this form's to say.
 */
export async function PUT(req: NextRequest, { params }: Params) {
  const { addressId } = await params
  const body = (await req.json().catch(() => ({}))) as Record<string, unknown>

  return proxyBackendCall(() =>
    backendFetch<CustomerAddress>(`/api/customer/v1/addresses/${encodeURIComponent(addressId)}`, {
      method: "PUT",
      body  : JSON.stringify({
        label               : body.label,
        addressLine1        : body.addressLine1,
        addressLine2        : body.addressLine2,
        city                : body.city,
        postalCode          : body.postalCode,
        deliveryInstructions: body.deliveryInstructions,
        latitude            : body.latitude,
        longitude           : body.longitude,
        expectedUpdatedAt   : body.expectedUpdatedAt,
      }),
    }),
  )
}

/*
 * DELETE /api/account/addresses/:id — remove an address, and forget it on this
 * device in the same response.
 *
 * Without the cookie half, every market that was delivering to the deleted
 * address would keep a dead id for a year. The resolver would survive it (it
 * falls back to the city default), but nothing should rely on that.
 */
export async function DELETE(
  req: NextRequest,
  { params }: Params,
) {
  const { addressId } = await params
  try {
    const result = await backendFetch<{ id: string }>(
      `/api/customer/v1/addresses/${encodeURIComponent(addressId)}`,
      { method: "DELETE" },
    )
    const res = NextResponse.json({ status: "success", data: result })
    const cookie = withoutAddress(parseDeliveryCookie(req.cookies.get(DELIVERY_COOKIE)?.value), addressId)
    res.cookies.set(DELIVERY_COOKIE, serializeDeliveryCookie(cookie), COOKIE_OPTIONS)
    return res
  } catch (err) {
    return envelopeError(err)
  }
}
