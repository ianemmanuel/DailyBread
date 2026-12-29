import "server-only"
import { cache } from "react"
import type { Storefront } from "@repo/types/customer-app"

import { backendFetch, BackendApiError } from "@/lib/api/server"
import { getMarketScope, pointParams } from "@/lib/market/context"
import { targetLabel } from "@/lib/market/resolve"

/*
 * One storefront: the kitchen, its menu and its hours.
 *
 * ── The delivery point is this market's own ────────────────────────────────
 *
 * An outlet id carries no city, so the first read learns it, anonymously: a shared
 * link usually meets somebody with no cookie at all, and the menu, the prices and
 * the hours are the same either way. When this customer delivers somewhere in that
 * market, a second read carries the point, and only then does the page say how far
 * it is and whether the outlet delivers there. Without a point it claims neither
 * (principle 11).
 *
 * ── 404 is an answer, not an error ─────────────────────────────────────────
 *
 * The backend returns 404 for an outlet that does not exist AND for one that
 * is suspended, unpublished, or sitting in an area that cannot sell — an
 * opaque id must not be probeable (principle 6). `null` therefore means "there
 * is nothing here to show you" and the page renders its one honest not-found,
 * rather than inventing a reason it was never told. Anything else throws and
 * reaches the error boundary, so a broken backend can never be drawn as a
 * missing restaurant.
 *
 * ── Nothing here caches ────────────────────────────────────────────────────
 *
 * Prices, offers, open-now and per-dish availability are all live, and the
 * logo and cover arrive as short-lived SIGNED URLs (merchant media lives in the
 * private bucket) — a cached page would hand out dead image links. Dish photos
 * are stable public URLs; it is the rest of the payload that cannot be cached.
 */
export const getStorefront = cache(async (outletId: string): Promise<Storefront | null> => {
  try {
    return await backendFetch<Storefront>(outletPath(outletId), { anonymous: true })
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
})

const outletPath = (outletId: string) => `/api/customer/v1/outlets/${encodeURIComponent(outletId)}`

export interface StoreVisit {
  store    : Storefront
  /** Where this customer delivers to in the outlet's market; null for nowhere. */
  deliverTo: string | null
}

/** The storefront as this customer sees it. A failed located read is not a failed
 *  page: the menu is shown with no delivery claim. */
export async function getStoreVisit(outletId: string): Promise<StoreVisit | null> {
  const store = await getStorefront(outletId)
  if (!store) return null
  try {
    const scope = await getMarketScope(store.city.slug)
    if (scope?.mode !== "delivery") return { store, deliverTo: null }
    const located = await backendFetch<Storefront>(`${outletPath(outletId)}?${pointParams(scope.point)}`)
    return { store: located, deliverTo: targetLabel(scope.target) }
  } catch (err) {
    console.error("[storefront] Could not check delivery; showing the menu without it.", err)
    return { store, deliverTo: null }
  }
}
