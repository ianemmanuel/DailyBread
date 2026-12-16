import type { CustomerMarket } from "@repo/types/backend"

/*
 * "Your cities", and which address and which market are the defaults.
 *
 * PURE, and the only place these answers are computed — the session, the
 * address book and every write that reports back all go through it, so the
 * customer can never be shown two different defaults. The Go session ports it
 * step for step (customer/internal/session resolveMarkets).
 *
 * A market is a listed MarketplaceArea (Go ADR-0003 decision 1), never a City:
 * "Your cities" is only the customer-facing word. Geography owns the area;
 * this module owns the customer's choices about it.
 *
 * ── What is stored and what is derived ─────────────────────────────────────
 *
 * Stored (ConsumerMarket, keyed by marketplaceAreaId): the CHOICES — "I
 * picked this market", "this is my default address here", "this is my default
 * market". A boundary redraw cannot invalidate a choice.
 *
 * Derived, every read: which market each ADDRESS is in. That is Geography's
 * placement of its pin, so the caller reads it fresh and hands it in. A stored
 * default address that is no longer placed in its market is simply not
 * honoured — the claim is checked, never trusted (principle 4).
 *
 * ── The fallbacks, and why each exists ─────────────────────────────────────
 *
 *   market default address explicit choice → the market's most recent
 *                          address. A market with addresses always has a
 *                          default, so the market bar never shows "choose" to
 *                          someone who has already told us where they live.
 *   default market         explicit choice → the most recently SELECTED
 *                          market → the market of the most recent address.
 *                          This is where signing in lands, and "where you were
 *                          last" is the honest answer when nobody chose.
 *
 * A market that is no longer listed (retired, de-authorized, or its country
 * closed to customers) is dropped entirely: it is not a market anyone can
 * enter, so it must not be offered or landed on.
 */

export interface MarketRowInput {
  marketplaceAreaId: string
  isDefault        : boolean
  defaultAddressId : string | null
  lastSelectedAt   : Date
}

export interface AddressMarketInput {
  id               : string
  /** The listed market Geography places the pin in NOW, or null. */
  marketplaceAreaId: string | null
  createdAt        : Date
}

/** A listed market, as Geography lists it. */
export interface ListedMarketInfo {
  id       : string
  slug     : string
  name     : string
  countryId: string
}

export interface ResolvedCustomerMarkets {
  markets        : CustomerMarket[]
  defaultMarketId: string | null
  /** marketplaceAreaId → that market's default address id. Only markets that have one. */
  defaultAddressByMarket: Map<string, string>
}

export function resolveCustomerMarkets(input: {
  rows     : readonly MarketRowInput[]
  addresses: readonly AddressMarketInput[]
  listed   : ReadonlyMap<string, ListedMarketInfo>
}): ResolvedCustomerMarkets {
  const { rows, addresses, listed } = input

  const rowByMarket = new Map(rows.filter((r) => listed.has(r.marketplaceAreaId)).map((r) => [r.marketplaceAreaId, r]))

  /* Newest first, so [0] is "the most recent address" wherever it is needed. */
  const newestFirst = [...addresses].sort((a, b) => b.createdAt.getTime() - a.createdAt.getTime())
  const addressesByMarket = new Map<string, AddressMarketInput[]>()
  for (const address of newestFirst) {
    if (!address.marketplaceAreaId || !listed.has(address.marketplaceAreaId)) continue
    const list = addressesByMarket.get(address.marketplaceAreaId) ?? []
    list.push(address)
    addressesByMarket.set(address.marketplaceAreaId, list)
  }

  const marketIds = new Set([...rowByMarket.keys(), ...addressesByMarket.keys()])

  const defaultAddressByMarket = new Map<string, string>()
  for (const marketId of marketIds) {
    const here = addressesByMarket.get(marketId) ?? []
    const claimed = rowByMarket.get(marketId)?.defaultAddressId
    const chosen = here.find((a) => a.id === claimed) ?? here[0]
    if (chosen) defaultAddressByMarket.set(marketId, chosen.id)
  }

  const defaultMarketId =
    [...rowByMarket.values()].find((r) => r.isDefault)?.marketplaceAreaId
    ?? [...rowByMarket.values()].sort((a, b) => b.lastSelectedAt.getTime() - a.lastSelectedAt.getTime())[0]?.marketplaceAreaId
    ?? newestFirst.find((a) => a.marketplaceAreaId && listed.has(a.marketplaceAreaId))?.marketplaceAreaId
    ?? null

  const markets: CustomerMarket[] = [...marketIds].map((marketId) => {
    const market = listed.get(marketId)!
    const row = rowByMarket.get(marketId)
    return {
      marketplaceAreaId: marketId,
      slug             : market.slug,
      name             : market.name,
      countryId        : market.countryId,
      isDefault        : marketId === defaultMarketId,
      defaultAddressId : defaultAddressByMarket.get(marketId) ?? null,
      addressCount     : addressesByMarket.get(marketId)?.length ?? 0,
      lastSelectedAt   : row ? row.lastSelectedAt.toISOString() : null,
    }
  })

  markets.sort((a, b) =>
    Number(b.isDefault) - Number(a.isDefault)
    || (b.lastSelectedAt ?? "").localeCompare(a.lastSelectedAt ?? "")
    || a.name.localeCompare(b.name))

  return { markets, defaultMarketId, defaultAddressByMarket }
}
