import { adminFetch } from "@/lib/api"
import type { MarketplaceArea, MarketplaceAreaList, MarketplaceAreaRevision } from "@repo/types/admin-app"

// Server-side reads of the marketplace areas (Go backend). Uncached: the page
// must show a write at once, and an admin's scope decides what comes back.

const BASE = "/admin/v1/geography/marketplace-areas"

export function listMarketplaceAreas(query: { countryId?: string; state?: string } = {}) {
  const qs = new URLSearchParams()
  if (query.countryId) qs.set("countryId", query.countryId)
  if (query.state) qs.set("state", query.state)
  const suffix = qs.size ? `?${qs}` : ""
  return adminFetch<MarketplaceAreaList>(`${BASE}${suffix}`, { cache: "no-store" })
}

export function getMarketplaceArea(id: string) {
  return adminFetch<MarketplaceArea>(`${BASE}/${encodeURIComponent(id)}`, { cache: "no-store" })
}

export function getMarketplaceAreaHistory(id: string) {
  return adminFetch<MarketplaceAreaRevision[]>(`${BASE}/${encodeURIComponent(id)}/history`, { cache: "no-store" })
}
