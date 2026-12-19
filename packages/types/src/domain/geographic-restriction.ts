//* src/domain/geographic-restriction.ts
//
// Geographic restrictions (Go ADR-0003 §2.6, geography slice 7): the contract
// of the Go backend's /api/admin/v1/geography/restrictions. The Go backend is
// the producer; change both together. Nothing evaluates restrictions yet
// (slice 8).

import type { MarketplaceAreaBoundary, MarketplaceAreaState } from "./marketplace-area"
import type { OperationalZoneState } from "./operational-zone"

/** Derived by the server from the clock; never stored and never computed by a client. */
export type GeographicRestrictionState = "SCHEDULED" | "ACTIVE" | "EXPIRED" | "LIFTED"

/** Exactly one per restriction. */
export type GeographicRestrictionTargetKind = "BOUNDARY" | "MARKETPLACE_AREA" | "OPERATIONAL_ZONE"

export const GEOGRAPHIC_RESTRICTION_CATEGORIES = [
  "SECURITY", "CIVIL_UNREST", "INFRASTRUCTURE", "REGULATORY", "ENVIRONMENTAL", "PERMANENT_NO_SERVICE", "OTHER",
] as const
export type GeographicRestrictionCategory = (typeof GEOGRAPHIC_RESTRICTION_CATEGORIES)[number]

/** What a restriction blocks. "All delivery" is both delivery flags. */
export interface GeographicRestrictionEffects {
  blocksRegistration    : boolean
  blocksOrdering        : boolean
  blocksPlatformDelivery: boolean
  blocksMerchantDelivery: boolean
  blocksPickup          : boolean
}

/** What the viewer may do now, computed by the server from the state and the clock. */
export interface GeographicRestrictionActions {
  modify     : boolean
  /** The start can change only while the restriction is scheduled. */
  modifyStart: boolean
  lift       : boolean
}

export interface GeographicRestriction {
  id        : string
  countryId : string
  country   : { id: string; name: string; code: string }
  targetKind: GeographicRestrictionTargetKind
  /** The restriction's own boundary (null for an area or zone target). */
  boundaries: MarketplaceAreaBoundary | null
  /** What it covers now, for drawing: its own boundary, or the target's current one. Read, never a stored copy. */
  geometry  : MarketplaceAreaBoundary | null
  marketplaceArea: { id: string; name: string; state: MarketplaceAreaState } | null
  operationalZone: { id: string; name: string; state: OperationalZoneState; marketplaceAreaId: string; areaName: string } | null
  category  : GeographicRestrictionCategory
  /** Internal: never shown to merchants or customers (decision 16). */
  reason    : string
  effects   : GeographicRestrictionEffects
  startsAt  : string
  /** null: until lifted. */
  endsAt    : string | null
  state     : GeographicRestrictionState
  liftedAt  : string | null
  liftedById: string | null
  liftReason: string | null
  createdById: string | null
  createdAt : string
  /** The optimistic-lock version: send it back as `expectedUpdatedAt`. */
  updatedAt : string
  /** Present on a single read and on write responses. */
  actions?  : GeographicRestrictionActions
}

export interface GeographicRestrictionList {
  items: GeographicRestriction[]
  total: number
  /** Whether this viewer may create one: the server's create rule (the write
   *  key and a GLOBAL or COUNTRY scope; a MARKET admin creates none). */
  canCreate: boolean
}

export type GeographicRestrictionRevisionAction = "created" | "modified" | "lifted"

export interface GeographicRestrictionRevision {
  id       : string
  action   : GeographicRestrictionRevisionAction
  reason   : string | null
  snapshot : Record<string, unknown>
  actor    : { id: string; name: string; email: string }
  createdAt: string
}

/** Exactly one of `boundaries` (with `countryId`), `marketplaceAreaId`, `operationalZoneId`. */
export interface CreateGeographicRestrictionRequest {
  countryId?         : string
  boundaries?        : MarketplaceAreaBoundary
  marketplaceAreaId? : string
  operationalZoneId? : string
  category           : GeographicRestrictionCategory
  reason             : string
  effects            : Partial<GeographicRestrictionEffects>
  /** Omitted: starts now. */
  startsAt?          : string
  /** Omitted or null: until lifted. */
  endsAt?            : string | null
}

/** Absent fields are unchanged; `endsAt: null` means until lifted. */
export interface ModifyGeographicRestrictionRequest {
  expectedUpdatedAt: string
  category?        : GeographicRestrictionCategory
  reason?          : string
  effects?         : Partial<GeographicRestrictionEffects>
  /** Only while scheduled. */
  startsAt?        : string
  endsAt?          : string | null
  /** Only for a restriction with its own boundary. */
  boundaries?      : MarketplaceAreaBoundary
  /** The note on the revision; required while the restriction is active. */
  changeReason?    : string
}

export interface LiftGeographicRestrictionRequest {
  expectedUpdatedAt: string
  /** Required. A lift before the start is a cancellation. */
  reason           : string
}

/** The refusal codes the routes return (besides VALIDATION_ERROR and NOT_FOUND). */
export type GeographicRestrictionErrorCode =
  | "RESTRICTION_LIFTED"
  | "RESTRICTION_EXPIRED"
  | "RESTRICTION_STARTED"
  | "RESTRICTION_TARGET_RETIRED"
  | "INVALID_GEOMETRY"
  | "CONCURRENT_MODIFICATION"
