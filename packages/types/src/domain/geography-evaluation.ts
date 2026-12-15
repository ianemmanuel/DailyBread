//* src/domain/geography-evaluation.ts
//
// Geography evaluation (Go ADR-0003 §5 and §13, geography slice 8): the
// contract of the Go backend's admin location check
// (GET /api/admin/v1/geography/check) and of its internal evaluation routes
// (POST /internal/v1/geography/*, called only by the Express backend's
// lib/geography/client.ts). The Go backend is the producer and the only
// evaluator; change both together, and never compute a decision in a client.

import type { GeoStatus } from "../enums"
import type { MarketplaceAreaState } from "./marketplace-area"
import type { OperationalZoneState } from "./operational-zone"
import type { GeographicRestrictionCategory, GeographicRestrictionEffects, GeographicRestrictionTargetKind } from "./geographic-restriction"

/** Listed strongest first (decision D4); a decision lists each at most once, in this order. */
export const GEOGRAPHY_REASON_CODES = [
  "COUNTRY_NOT_OPEN",
  "OTHER_MARKETPLACE_AREA",
  "LOCATION_RESTRICTED",
  "OUTSIDE_MARKETPLACE_AREA",
  "DESTINATION_NOT_OPEN",
  "REGISTRATION_CLOSED",
  "ARRANGEMENT_NOT_AVAILABLE",
  "EXTERNAL_DELIVERY_DISABLED",
] as const
export type GeographyReasonCode = (typeof GEOGRAPHY_REASON_CODES)[number]

/** `allowed` is true exactly when `reasons` is empty. */
export interface GeographyDecision {
  allowed: boolean
  reasons: GeographyReasonCode[]
}

export const GEOGRAPHY_CAPABILITIES = [
  "registration", "ordering", "platformDelivery", "merchantDelivery", "pickup", "mealPlans",
] as const
export type GeographyCapability = (typeof GEOGRAPHY_CAPABILITIES)[number]

// ---- the admin location check --------------------------------------------

export interface GeographyCheckCountry {
  id    : string
  name  : string
  code  : string
  status: GeoStatus
  readyForMerchantOnboarding: boolean
  readyForCustomerOperations: boolean
}

export interface GeographyCheckArea {
  id        : string
  name      : string
  publicName: string
  state     : MarketplaceAreaState
  timezone  : string
  outletRegistrationEnabled      : boolean
  externalPlatformDeliveryEnabled: boolean
  externalMerchantDeliveryEnabled: boolean
}

export interface GeographyCheckZone {
  id        : string
  name      : string
  publicName: string
  state     : OperationalZoneState
  orderingEnabled        : boolean
  platformDeliveryEnabled: boolean
  merchantDeliveryEnabled: boolean
  pickupEnabled          : boolean
  mealPlansEnabled       : boolean
}

export interface GeographyCheckRestriction {
  id        : string
  targetKind: GeographicRestrictionTargetKind
  /** The area or zone id; null for a restriction's own boundary. */
  targetId  : string | null
  category  : GeographicRestrictionCategory
  reason    : string
  effects   : GeographicRestrictionEffects
  startsAt  : string
  endsAt    : string | null
}

export interface GeographyCheckOutcome {
  registration: GeographyDecision
  /** Geographic eligibility as a delivery destination only (decision D3); null outside every area. */
  destinationEligibility: GeographyDecision | null
  capabilities: Record<GeographyCapability, { effective: boolean }>
}

/**
 * A location as the admin may see it. Out of the admin's scope, or on ground
 * no area covers, it is the empty result: country and area null, every
 * capability not effective. `zone` is present only with settings:zones:read,
 * `restrictions` only with settings:restrictions:read.
 */
export interface GeographyCheckResult {
  /** The instant restrictions were judged at. */
  at     : string
  country: GeographyCheckCountry | null
  area   : GeographyCheckArea | null
  outcome: GeographyCheckOutcome
  zone?        : GeographyCheckZone | null
  restrictions?: GeographyCheckRestriction[]
}
