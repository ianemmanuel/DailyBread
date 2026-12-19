import type { GeographyClient, Point } from "./client"
import { GEOGRAPHY_MAX_BATCH } from "./client"

/*
 * A MARKET admin's reach over records that only have a point (an outlet, and
 * what hangs off it: listings, meal moderation, escalations). Go ADR-0003
 * §18, slice 13 decision 3: a record is in a MARKET scope when Geography's
 * point policy PLACES its point in the admin's area — the same placement a
 * customer's point gets. Express runs no spatial rule and caches nothing.
 *
 * Fails closed: a GeographyUnavailableError propagates, so a caller refuses
 * (503) or shows "unavailable"; nothing is ever treated as in scope because
 * Geography could not answer. A record with no point is in no market.
 */

/** The marketplace area each point is placed in (null: outside every area, or no point). */
export async function placedAreaIds(
  client: Pick<GeographyClient, "pointPolicy">,
  points: readonly (Point | null)[],
): Promise<(string | null)[]> {
  const out: (string | null)[] = points.map(() => null)
  const asked: { index: number; point: Point }[] = []
  points.forEach((p, index) => { if (p) asked.push({ index, point: p }) })
  for (let i = 0; i < asked.length; i += GEOGRAPHY_MAX_BATCH) {
    const batch = asked.slice(i, i + GEOGRAPHY_MAX_BATCH)
    const results = await client.pointPolicy({ points: batch.map((b) => b.point) })
    batch.forEach((b, j) => { out[b.index] = results[j]?.placement.marketplaceAreaId ?? null })
  }
  return out
}

/** The items whose point is placed in one of `areaIds`, in their original order. */
export async function keepInMarkets<T>(
  client: Pick<GeographyClient, "pointPolicy">,
  items: readonly T[],
  pointOf: (item: T) => Point | null,
  areaIds: readonly string[],
): Promise<T[]> {
  if (items.length === 0 || areaIds.length === 0) return []
  const placed = await placedAreaIds(client, items.map(pointOf))
  return items.filter((_, i) => { const a = placed[i]; return a !== null && a !== undefined && areaIds.includes(a) })
}

/** An outlet's point, or null when it has none (then it is in no market). */
export function outletPoint(o: { latitude: number | null; longitude: number | null }): Point | null {
  return o.latitude === null || o.longitude === null ? null : { latitude: o.latitude, longitude: o.longitude }
}
