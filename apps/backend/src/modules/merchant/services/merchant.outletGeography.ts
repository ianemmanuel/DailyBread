import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { geography, GeographyUnavailableError, type PointPolicyResult } from "@/lib/geography"
import type { GeographyReasonCode, OutletGeography, OutletGeographyBlocker } from "@repo/types/backend"

/*
 * The outlet's geography, asked of the Go backend (Go ADR-0003 §5, §13;
 * geography slice 9). Geography decides where an outlet may register and what
 * it may do at its point; this module only asks, copies the answer and turns
 * "could not ask" into a refusal. It holds no geography rule (decision 12):
 * every reason code below is Go's, unchanged. Whether the outlet itself is
 * approved, open or published stays here, with Merchant Management.
 */

const log = logger.child({ module: "merchant-outlet-geography" })

interface Point { latitude: number; longitude: number }

/*
 * Merchant-facing words for Go's registration refusals. Generic on purpose: a
 * restriction's reason and category are never shown (decision 16).
 */
const REGISTRATION_REFUSAL: Record<GeographyReasonCode, string> = {
  COUNTRY_NOT_OPEN          : "New outlets can't be registered in your country right now.",
  OTHER_MARKETPLACE_AREA    : "This location is outside the areas where outlets can be registered.",
  LOCATION_RESTRICTED       : "Outlets can't be registered at this location right now.",
  OUTSIDE_MARKETPLACE_AREA  : "This location is outside the areas where outlets can be registered.",
  DESTINATION_NOT_OPEN      : "Outlets can't be registered at this location right now.",
  REGISTRATION_CLOSED       : "Outlet registration isn't open in this area yet.",
  ARRANGEMENT_NOT_AVAILABLE : "Outlets can't be registered at this location right now.",
  EXTERNAL_DELIVERY_DISABLED: "Outlets can't be registered at this location right now.",
}

export const GEOGRAPHY_UNAVAILABLE_MESSAGE = "Outlet locations can't be checked right now. Please try again in a moment."

/**
 * Refuses unless Go's §5.1 allows registering an outlet of a merchant
 * registered in `countryId` at `point`: 422 with Go's strongest reason as the
 * code, or 503 GEOGRAPHY_UNAVAILABLE when Go cannot be asked. Never falls back
 * to any other rule. The merchant's preview (GET /api/merchant/v1/geography/
 * placement) asks Go the same question.
 */
export async function assertOutletRegistrationAllowed(countryId: string, point: Point): Promise<void> {
  let decision
  try {
    decision = await geography.registrationEligibility({ countryId, point })
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      log.warn({ cause: err.reason, status: err.status }, "Registration eligibility unavailable; outlet write refused")
      throw new ApiError(503, GEOGRAPHY_UNAVAILABLE_MESSAGE, "GEOGRAPHY_UNAVAILABLE")
    }
    throw err
  }
  if (!decision.allowed) {
    const code = decision.reasons[0]!
    throw new ApiError(422, REGISTRATION_REFUSAL[code], code, decision.reasons.map((r) => ({ field: "location", message: r })))
  }
}

/**
 * Whether an update moves the outlet's pin (decision D6, slice 9): only then is
 * the new point re-judged. Sending the same coordinates back — as the edit
 * form does — is not a move.
 */
export function pinMoved(
  existing: Point,
  input   : { latitude?: number | null; longitude?: number | null },
): boolean {
  return (input.latitude != null && input.latitude !== existing.latitude)
    || (input.longitude != null && input.longitude !== existing.longitude)
}

/** An outlet's geography as Go answered it, with each capability's blockers. */
export interface OutletGeographyAnswer {
  geography : OutletGeography
  ordering  : OutletGeographyBlocker[]
  mealPlans : OutletGeographyBlocker[]
}

const UNAVAILABLE: OutletGeographyAnswer = {
  geography: {
    available: false, area: null, zone: null,
    capabilities: { ordering: false, platformDelivery: false, merchantDelivery: false, pickup: false, mealPlans: false },
  },
  ordering : ["GEOGRAPHY_UNAVAILABLE"],
  mealPlans: ["GEOGRAPHY_UNAVAILABLE"],
}

/** Pure: Go's point-policy result for the outlet's point, or null when Go could not be asked. */
export function toOutletGeography(result: PointPolicyResult | null): OutletGeographyAnswer {
  if (!result) return UNAVAILABLE
  const { placement: p, capabilities: c } = result
  return {
    geography: {
      available: true,
      area: p.marketplaceAreaId && p.areaPublicName ? { id: p.marketplaceAreaId, publicName: p.areaPublicName } : null,
      // Only an ACTIVE zone is a place an outlet "is in" for its owner.
      zone: p.operationalZoneId && p.zonePublicName && p.zoneState === "ACTIVE"
        ? { id: p.operationalZoneId, publicName: p.zonePublicName }
        : null,
      capabilities: {
        ordering        : c.ordering.effective,
        platformDelivery: c.platformDelivery.effective,
        merchantDelivery: c.merchantDelivery.effective,
        pickup          : c.pickup.effective,
        mealPlans       : c.mealPlans.effective,
      },
    },
    ordering : [...c.ordering.reasons],
    mealPlans: [...c.mealPlans.reasons],
  }
}

/**
 * What Geography permits at the outlet's own point (Go point policy). An
 * outlet outside every authorized area has no capability (decision 7). When
 * Go cannot be asked the answer is "unavailable", which blocks.
 */
export async function resolveOutletGeography(point: Point): Promise<OutletGeographyAnswer> {
  try {
    const [result] = await geography.pointPolicy({ points: [point] })
    return toOutletGeography(result ?? null)
  } catch (err) {
    if (err instanceof GeographyUnavailableError) {
      log.warn({ cause: err.reason, status: err.status }, "Point policy unavailable; outlet geography reported unavailable")
      return toOutletGeography(null)
    }
    throw err
  }
}
