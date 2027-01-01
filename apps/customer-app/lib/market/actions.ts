import { clientFetch } from "@/lib/api/client"
import { forgetHomeMarket } from "@/lib/market/home-client"

/*
 * The browser's half of the market choice — every call goes through a route
 * handler that writes the per-market cookie from the SERVER's own read, and
 * the caller then `router.refresh()`es so the layout and the page re-render
 * from one fresh context. Nothing here decides anything.
 */

/** Browse the whole city (keeping the delivery point), or go back to it. */
export function setBrowsing(citySlug: string, browse: boolean) {
  return clientFetch("/api/location/browse", {
    method: "POST",
    body  : JSON.stringify({ citySlug, browse }),
  })
}

/** Deliver to one of the caller's saved addresses, in that address's city. */
export function deliverToAddress(addressId: string) {
  return clientFetch("/api/location/address", {
    method: "POST",
    body  : JSON.stringify({ addressId }),
  })
}

/** Fired when where the customer is, or which cities are theirs, changed, so the
 *  global city picker can relabel itself without polling. */
export const MARKET_CHANGED_EVENT = "dailybread:market-changed"

const marketChanged = () => window.dispatchEvent(new Event(MARKET_CHANGED_EVENT))

/** "I am in this city now", on this device only. It chooses nothing. */
export async function visitCity(citySlug: string) {
  await clientFetch("/api/markets/visit", {
    method   : "POST",
    body     : JSON.stringify({ citySlug }),
    keepalive: true,
  })
  marketChanged()
}

async function changeCity(citySlug: string, init: RequestInit) {
  await clientFetch(`/api/account/markets/${encodeURIComponent(citySlug)}`, init)
  forgetHomeMarket()
  marketChanged()
}

/** Make a city one of the customer's own. */
export const addCity = (citySlug: string) =>
  changeCity(citySlug, { method: "PUT", body: JSON.stringify({ isDefault: false }) })

/** Make it the city signing in lands on, and one of theirs if it was not. */
export const makeDefaultCity = (citySlug: string) =>
  changeCity(citySlug, { method: "PUT", body: JSON.stringify({ isDefault: true }) })

/** Take a city back. Refused while an address is saved there. */
export const removeCity = (citySlug: string) => changeCity(citySlug, { method: "DELETE" })
