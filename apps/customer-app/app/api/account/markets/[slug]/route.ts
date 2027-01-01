import type { NextRequest } from "next/server"
import type { CustomerMarketsResult } from "@repo/types/customer-app"

import { backendFetch } from "@/lib/api/server"
import { envelopeReject, proxyBackendCall } from "@/lib/api/proxy"
import { isCitySlug } from "@/lib/location/cookie"

/*
 * The signed-in customer's own cities, changed only because they said so.
 *
 *   PUT    { isDefault? }  add the city, or make it the one signing in lands on
 *   DELETE                 take it back; refused while an address is saved there
 *
 * Being on a city's pages is neither: that is /api/markets/visit, which this device
 * remembers and the account never hears of.
 */

type Params = { params: Promise<{ slug: string }> }

async function change(params: Params["params"], init: RequestInit) {
  const { slug } = await params
  if (!isCitySlug(slug)) return envelopeReject(400, "INVALID_CITY", "That is not a city we list.")
  return proxyBackendCall(() =>
    backendFetch<CustomerMarketsResult>(`/api/customer/v1/markets/${encodeURIComponent(slug)}`, init))
}

export async function PUT(req: NextRequest, { params }: Params) {
  const body = (await req.json().catch(() => null)) as { isDefault?: unknown } | null
  return change(params, { method: "PUT", body: JSON.stringify({ isDefault: body?.isDefault === true }) })
}

export async function DELETE(_req: NextRequest, { params }: Params) {
  return change(params, { method: "DELETE" })
}
