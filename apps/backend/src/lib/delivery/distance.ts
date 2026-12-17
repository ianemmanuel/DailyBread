/*
 * Great-circle distance, pure (no I/O). The customer feed's distance and
 * radius arithmetic (customer.discovery.ts) uses it. Moved here unchanged from
 * the retired @repo/geo package (geography slice 12); every geographic
 * DECISION is the Go backend's (lib/geography), never this file's.
 */

export interface GeoPoint {
  latitude : number
  longitude: number
}

// IUGG mean Earth radius, metres.
const EARTH_RADIUS_M = 6_371_008.8

/** Haversine distance between two lat/lng points, in metres. */
export function haversineMeters(a: GeoPoint, b: GeoPoint): number {
  const toRad = (deg: number) => (deg * Math.PI) / 180
  const dLat = toRad(b.latitude - a.latitude)
  const dLng = toRad(b.longitude - a.longitude)
  const lat1 = toRad(a.latitude)
  const lat2 = toRad(b.latitude)

  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(lat1) * Math.cos(lat2) * Math.sin(dLng / 2) ** 2

  return 2 * EARTH_RADIUS_M * Math.asin(Math.min(1, Math.sqrt(h)))
}
