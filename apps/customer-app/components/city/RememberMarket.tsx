"use client"

import * as React from "react"

import { LAST_MARKET_COOKIE, parseLastMarket } from "@/lib/location/cookie"
import { visitCity } from "@/lib/market/actions"

/*
 * Remembers the market the customer is in, on this device only (the navbar's city
 * chip, `/continue`, the doorways). Being here does not make it one of their cities:
 * "Add to your cities" does.
 *
 * Runs on MOUNT, never during render or on a link prefetch, and only when the
 * device's last market is a different city — one write per switch, not per
 * page. Renders nothing.
 */
export function RememberMarket({ citySlug }: { citySlug: string }) {
  React.useEffect(() => {
    const raw = document.cookie
      .split("; ")
      .find((part) => part.startsWith(`${LAST_MARKET_COOKIE}=`))
      ?.slice(LAST_MARKET_COOKIE.length + 1)
    if (parseLastMarket(raw)?.slug === citySlug) return

    visitCity(citySlug).catch(() => { /* Best effort: the page itself is unaffected. */ })
  }, [citySlug])

  return null
}
