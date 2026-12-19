//* src/domain/operational-zone.ts
//
// Operational zones (Go ADR-0003 §2.5, geography slice 6): the contract of
// the Go backend's /api/admin/v1/geography/operational-zones. The Go backend
// is the producer; change both together.

import type { MarketplaceAreaBoundary, MarketplaceAreaState } from "./marketplace-area"

export type OperationalZoneState = "DRAFT" | "ACTIVE" | "RETIRED"

/** What the viewer may do to the zone now, computed by the server. */
export interface OperationalZoneActions {
  edit            : boolean
  editBoundary    : boolean
  editCapabilities: boolean
  activate        : boolean
  deactivate      : boolean
  retire          : boolean
  delete          : boolean
}

/**
 * The five operating capabilities as configured. Registration is the area's
 * (MarketplaceArea.outletRegistrationEnabled). "Effective" is derived at
 * evaluation time and is never served.
 */
export interface OperationalZoneCapabilities {
  orderingEnabled        : boolean
  platformDeliveryEnabled: boolean
  merchantDeliveryEnabled: boolean
  pickupEnabled          : boolean
  mealPlansEnabled       : boolean
}

export interface OperationalZone {
  id                : string
  marketplaceAreaId : string
  area              : { id: string; name: string; state: MarketplaceAreaState }
  countryId         : string
  country           : { id: string; name: string; code: string }
  name              : string
  publicName        : string
  boundaries        : MarketplaceAreaBoundary | null
  state             : OperationalZoneState
  capabilities      : OperationalZoneCapabilities
  activatedAt       : string | null
  activatedById     : string | null
  retiredAt         : string | null
  retiredById       : string | null
  createdAt         : string
  /** The optimistic-lock version: send it back as `expectedUpdatedAt`. */
  updatedAt         : string
  /** Present on a single-zone read and on write responses. */
  actions?          : OperationalZoneActions
}

export interface OperationalZoneList {
  items: OperationalZone[]
  total: number
  /** Whether this viewer may create one: the server's create rule (the write
   *  key and a GLOBAL or COUNTRY scope; a MARKET admin creates none). */
  canCreate: boolean
}

export type OperationalZoneRevisionAction =
  | "created" | "updated" | "boundary_changed" | "capabilities_changed"
  | "activated" | "deactivated" | "retired" | "deleted"

export interface OperationalZoneRevision {
  id       : string
  action   : OperationalZoneRevisionAction
  reason   : string | null
  snapshot : Record<string, unknown>
  actor    : { id: string; name: string; email: string }
  createdAt: string
}

export interface CreateOperationalZoneRequest {
  marketplaceAreaId: string
  name             : string
  publicName       : string
  /** A drawn boundary, or `fromAreaBoundary`, or neither (a draft without one). Not both. */
  boundaries?      : MarketplaceAreaBoundary | null
  /** Start from a copy of the area's boundary (a market launched as a whole is one zone). */
  fromAreaBoundary?: boolean
  reason?          : string
}

export interface UpdateOperationalZoneRequest {
  expectedUpdatedAt: string
  name?            : string
  publicName?      : string
  reason?          : string
}

export interface SetOperationalZoneBoundaryRequest {
  expectedUpdatedAt: string
  /** null clears a draft's boundary; an active zone must keep one. */
  boundaries       : MarketplaceAreaBoundary | null
  /** Required while the zone is active. */
  reason?          : string
}

/** Absent flags are unchanged. A reason is required while the zone is active. */
export interface SetOperationalZoneCapabilitiesRequest extends Partial<OperationalZoneCapabilities> {
  expectedUpdatedAt: string
  reason?          : string
}

/** activate (reason optional), deactivate and retire (reason required). */
export interface OperationalZoneTransitionRequest {
  expectedUpdatedAt: string
  reason?          : string
}

/** The refusal codes the routes return (besides VALIDATION_ERROR, NOT_FOUND and the area ones). */
export type OperationalZoneErrorCode =
  | "ZONE_OUTSIDE_AREA"
  | "ZONE_OVERLAP"
  | "ZONE_NAME_TAKEN"
  | "ZONE_BOUNDARY_REQUIRED"
  | "ZONE_RETIRED"
  | "ZONE_ALREADY_ACTIVE"
  | "ZONE_NOT_ACTIVE"
  | "ZONE_NOT_DRAFT"
  | "ZONE_WAS_ACTIVATED"
  | "AREA_BOUNDARY_REQUIRED"
  | "AREA_NOT_AUTHORIZED"
  | "AREA_RETIRED"
  | "AREA_HAS_ACTIVE_ZONES"
  | "AREA_HAS_ZONES"
  | "INVALID_GEOMETRY"
  | "CONCURRENT_MODIFICATION"
