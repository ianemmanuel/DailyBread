import { prisma } from "@repo/db"
import type { GeoStatus, ZoneLevel, ZoneOperationalStatus } from "@repo/db"
import { resolveCapabilities } from "@repo/geo"
import type { CityBoundary, ResolvedZoneCapabilities, ZoneResolutionInput } from "@repo/geo/types"

/*
 * TEMPORARY, private to the admin market-signal recording (geography slice 9,
 * decision D5): where an admin-logged market signal falls in the OLD City/Zone
 * model, so the signal keeps its zoneId and withinCityBoundary. It moved here
 * from merchant.geography.service.ts when the merchant side left that model;
 * nothing else may import it, and no new caller may use it. Removed with
 * MarketSignal, Zone and @repo/geo in geography slice 12. Geography decisions
 * for anything new come from the Go backend (lib/geography).
 */

type ZoneRow = {
  id               : string
  name             : string
  boundaries       : unknown
  level            : ZoneLevel
  operationalStatus: ZoneOperationalStatus
  status           : GeoStatus
}

function toZoneInput(z: ZoneRow): ZoneResolutionInput {
  return {
    id               : z.id,
    name             : z.name,
    boundaries       : z.boundaries as ZoneResolutionInput["boundaries"],
    level            : z.level,
    operationalStatus: z.operationalStatus,
    status           : z.status,
  }
}

/** A stored boundary that isn't a well-formed Polygon/MultiPolygon is "unset". */
function normalizeBoundary(value: unknown): CityBoundary | null {
  if (!value || typeof value !== "object") return null
  const type = (value as { type?: unknown }).type
  if (type !== "Polygon" && type !== "MultiPolygon") return null
  const coordinates = (value as { coordinates?: unknown }).coordinates
  if (!Array.isArray(coordinates) || coordinates.length === 0) return null
  return value as CityBoundary
}

/** The old model's answer at a point in a city; null when the city does not exist. */
export async function legacyMarketSignalPlacement(
  cityId: string,
  point : { latitude: number; longitude: number },
): Promise<ResolvedZoneCapabilities | null> {
  const city = await prisma.city.findUnique({
    where : { id: cityId },
    select: {
      status  : true,
      boundary: true,
      zones   : {
        where : { status: "ACTIVE" },
        select: { id: true, name: true, boundaries: true, level: true, operationalStatus: true, status: true },
      },
    },
  })
  if (!city) return null
  return resolveCapabilities({
    by          : "point",
    point,
    cityStatus  : city.status,
    cityBoundary: normalizeBoundary(city.boundary),
    zones       : city.zones.map(toZoneInput),
  })
}
