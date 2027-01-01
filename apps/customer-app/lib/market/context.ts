import "server-only"
import { cache } from "react"
import type {
  CityMarket, CustomerAddress, LocatedPoint,
} from "@repo/types/customer-app"

import { backendFetch } from "@/lib/api/server"
import { getAccountIfSignedIn } from "@/lib/data/account"
import { getCityDetail } from "@/lib/data/cities"
import { getMarketsSafe } from "@/lib/data/markets"
import { placeOfAddress, placeOfLocated, type PointPlace } from "@/lib/location/place"
import { getDeliveryCookie } from "@/lib/location/server"
import { resolveMarketChoice, type ResolvedChoice, type ResolvedTarget } from "./resolve"

/*
 * Everything a market page needs to know about the customer, resolved ONCE per
 * request and shared by the market bar and every section below it.
 *
 * ── Why the market bar is rendered on the server now ───────────────────────
 *
 * The bar used to read the cookie in the browser so the city page could stay
 * static — and could therefore never see a signed-in customer's default
 * address, and went stale after its own changes. Now that every market page is
 * scoped by the customer's delivery choice (the city page included, on
 * explicit direction), the layout is dynamic anyway, so the bar is simply
 * rendered from the same context as the page. One answer, drawn twice.
 *
 * ── MarketContext vs MarketScope ───────────────────────────────────────────
 *
 * The CONTEXT is what the customer chose (deliver to Home / browse Nairobi)
 * and what they could choose from. The SCOPE is what the data reads should do
 * with it, which needs one more fact from the backend: where Geography places
 * that point and whether it allows ordering there. Only an eligible point in
 * THIS market narrows anything; which kitchens reach it is the feed's answer.
 */

export type AccountStatus = "anonymous" | "ok" | "pending" | "suspended" | "deleted" | "error"

export interface MarketContext {
  market : CityMarket
  account: AccountStatus
  /** The customer's saved addresses Geography places in THIS market, newest
   *  first. An address in another market is never offered here. */
  addresses           : CustomerAddress[]
  cityDefaultAddressId: string | null
  /** A signed-in customer who has not chosen this market: it can be added to theirs. */
  canAdd              : boolean
  choice              : ResolvedChoice
}

export const getMarketContext = cache(async (citySlug: string): Promise<MarketContext | null> => {
  const [market, cookie, account] = await Promise.all([
    getCityDetail(citySlug),
    getDeliveryCookie(),
    getAccountIfSignedIn(),
  ])
  if (!market) return null

  const session = account.kind === "ok" ? account.session : null
  const addresses = (session?.addresses ?? [])
    .filter((address) => address.serviceability.marketplaceAreaId === market.city.id)
  /* Per-market defaults live in the customer's markets (ConsumerMarket),
   * keyed by the same area this page is: `market.city.id` is its id. */
  const mine = session?.markets.find((m) => m.marketplaceAreaId === market.city.id)
  const cityDefaultAddressId = mine?.defaultAddressId ?? null

  return {
    market,
    account: account.kind,
    addresses,
    cityDefaultAddressId,
    canAdd : session !== null && !mine?.isChosen,
    choice : resolveMarketChoice(cookie.markets[market.city.slug], addresses, cityDefaultAddressId),
  }
})

/** How a delivery point travels to the backend. A saved address goes as its id
 *  and the backend re-resolves the row it owns; only a pin sends coordinates. */
export type PointQuery =
  | { addressId: string }
  | { latitude: number; longitude: number }

export type MarketScope =
  /** City-wide inventory. */
  | { mode: "browse"; citySlug: string; context: MarketContext }
  /** Narrowed to what can reach a serviceable point. */
  | {
      mode          : "delivery"
      citySlug      : string
      context       : MarketContext
      target        : ResolvedTarget
      point         : PointQuery
      place         : PointPlace
    }
  /**
   * The customer asked to deliver, and we cannot deliver there — an area not
   * launched, paused, or a point that now resolves into another city. The
   * data is CITY-WIDE (their city's inventory is still worth seeing) and every
   * page says plainly that delivery is not available at this address.
   * `place` is null only when the check itself failed.
   */
  | {
      mode          : "unavailable"
      citySlug      : string
      context       : MarketContext
      target        : ResolvedTarget
      place         : PointPlace | null
    }

export const getMarketScope = cache(async (citySlug: string): Promise<MarketScope | null> => {
  const context = await getMarketContext(citySlug)
  if (!context) return null

  const slug = context.market.city.slug
  const { choice } = context
  if (choice.mode === "browse") return { mode: "browse", citySlug: slug, context }

  const { target } = choice
  const point: PointQuery = target.kind === "address"
    ? { addressId: target.address.id }
    : { latitude: target.latitude, longitude: target.longitude }

  /* An address's answer was resolved by the backend in this same request (the
   * session carries it); a pin asks Geography (GET /geo/locate). */
  let place: PointPlace | null
  if (target.kind === "address") {
    place = placeOfAddress(target.address.serviceability, await getMarketsSafe())
  } else {
    try {
      place = placeOfLocated(await backendFetch<LocatedPoint>(
        `/api/customer/v1/geo/locate?latitude=${target.latitude}&longitude=${target.longitude}`,
        { anonymous: true },
      ))
    } catch (err) {
      console.error("[market-scope] Could not check a pinned point; showing the city.", err)
      place = null
    }
  }

  if (place?.isEligible && place.marketId === context.market.city.id) {
    return { mode: "delivery", citySlug: slug, context, target, point, place }
  }
  return { mode: "unavailable", citySlug: slug, context, target, place }
})

export function pointParams(point: PointQuery): URLSearchParams {
  return "addressId" in point
    ? new URLSearchParams({ addressId: point.addressId })
    : new URLSearchParams({ latitude: String(point.latitude), longitude: String(point.longitude) })
}
