import type { Market } from "@repo/types/customer-app"

import { proxyBackendCall } from "@/lib/api/proxy"
import { getAccountIfSignedIn } from "@/lib/data/account"
import { getMarkets } from "@/lib/data/markets"

/*
 * GET /api/markets — what the global city picker lists.
 *
 *   markets            every listed market (the same cached read as /city)
 *   yours              the customer's market slugs, in the backend's order —
 *                      the default first — so the picker never re-derives it
 *   defaultMarketSlug  their default market
 *
 * Loaded when the picker OPENS, so no page pays for it on render. A signed-out
 * visitor costs no account read at all.
 */

export interface MarketPickerData {
  markets        : Market[]
  yours          : string[]
  defaultMarketSlug: string | null
}

export async function GET() {
  return proxyBackendCall<MarketPickerData>(async () => {
    const [markets, account] = await Promise.all([getMarkets(), getAccountIfSignedIn()])
    if (account.kind !== "ok") return { markets, yours: [], defaultMarketSlug: null }

    const { markets: mine, defaultMarketSlug } = account.session
    return { markets, yours: mine.map((m) => m.slug), defaultMarketSlug }
  })
}
