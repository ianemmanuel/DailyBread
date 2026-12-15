import { adminFetch } from "@/lib/api"
import type { GeographicRestriction, GeographicRestrictionList, GeographicRestrictionRevision } from "@repo/types/admin-app"

// Server-side reads of the geographic restrictions (Go backend). Uncached:
// state depends on the clock and a write must show at once. The server
// derives the state; this module never does.

const BASE = "/admin/v1/geography/restrictions"

export interface RestrictionQuery { state?: string; countryId?: string; targetKind?: string; areaId?: string; zoneId?: string }

export function listRestrictions(query: RestrictionQuery = {}) {
  const qs = new URLSearchParams()
  for (const [k, v] of Object.entries(query)) if (v) qs.set(k, v)
  const suffix = qs.size ? `?${qs}` : ""
  return adminFetch<GeographicRestrictionList>(`${BASE}${suffix}`, { cache: "no-store" })
}

export function getRestriction(id: string) {
  return adminFetch<GeographicRestriction>(`${BASE}/${encodeURIComponent(id)}`, { cache: "no-store" })
}

export function getRestrictionHistory(id: string) {
  return adminFetch<GeographicRestrictionRevision[]>(`${BASE}/${encodeURIComponent(id)}/history`, { cache: "no-store" })
}
