import type { NextRequest } from "next/server"
import type { SelectionQuote, SelectionQuoteRequest } from "@repo/types/customer-app"

import { envelopeReject, proxyBackendCall } from "@/lib/api/proxy"
import { backendFetch } from "@/lib/api/server"
import { isCitySlug } from "@/lib/location/cookie"
import { getMarketScope } from "@/lib/market/context"
import { targetLabel } from "@/lib/market/resolve"

/*
 * POST /api/quote — what a selection costs, for the meal page.
 *
 *   { citySlug, outletId, fulfilAt?, reviewedKey?, lines }
 *
 * The delivery point is never taken from the browser: it is this market's own
 * choice (the cookie or the account's default), resolved here on every call, so a
 * customer who changed where they deliver is quoted for the new place. No price
 * is forwarded; the backend reads none.
 */
export interface QuoteAnswer {
  quote    : SelectionQuote
  /** Where the quote delivers to; null when nothing was chosen. */
  deliverTo: string | null
}

type Payload = Partial<Pick<SelectionQuoteRequest, "outletId" | "fulfilAt" | "reviewedKey" | "lines">> & { citySlug?: unknown }

export async function POST(req: NextRequest) {
  let payload: Payload
  try {
    payload = ((await req.json()) ?? {}) as Payload
  } catch {
    return envelopeReject(400, "INVALID_BODY", "That request could not be read.")
  }
  if (!isCitySlug(payload.citySlug) || !payload.outletId || !Array.isArray(payload.lines)) {
    return envelopeReject(400, "INVALID_BODY", "That request could not be read.")
  }
  const { citySlug, outletId, fulfilAt, reviewedKey, lines } = payload

  return proxyBackendCall<QuoteAnswer>(async () => {
    const scope = await getMarketScope(citySlug as string)
    const delivering = scope?.mode === "delivery" ? scope : null
    const body: SelectionQuoteRequest = {
      outletId: outletId!, lines: lines!,
      ...(fulfilAt ? { fulfilAt } : {}),
      ...(reviewedKey ? { reviewedKey } : {}),
      ...(delivering?.point ?? {}),
    }
    const quote = await backendFetch<SelectionQuote>("/api/customer/v1/selection-quotes", {
      method: "POST", body: JSON.stringify(body),
    })
    return { quote, deliverTo: delivering ? targetLabel(delivering.target) : null }
  })
}
