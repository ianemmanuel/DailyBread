import { adminFetch } from "@/lib/api"
import type { OperationalZone, OperationalZoneList, OperationalZoneRevision } from "@repo/types/admin-app"

// Server-side reads of the operational zones (Go backend). Uncached: the page
// must show a write at once, and an admin's scope decides what comes back.

const BASE = "/admin/v1/geography/operational-zones"

export function listOperationalZones(query: { areaId?: string; countryId?: string; state?: string } = {}) {
  const qs = new URLSearchParams()
  if (query.areaId) qs.set("areaId", query.areaId)
  if (query.countryId) qs.set("countryId", query.countryId)
  if (query.state) qs.set("state", query.state)
  const suffix = qs.size ? `?${qs}` : ""
  return adminFetch<OperationalZoneList>(`${BASE}${suffix}`, { cache: "no-store" })
}

export function getOperationalZone(id: string) {
  return adminFetch<OperationalZone>(`${BASE}/${encodeURIComponent(id)}`, { cache: "no-store" })
}

export function getOperationalZoneHistory(id: string) {
  return adminFetch<OperationalZoneRevision[]>(`${BASE}/${encodeURIComponent(id)}/history`, { cache: "no-store" })
}
