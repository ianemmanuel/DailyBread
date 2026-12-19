//* src/domain/marketplace-area.ts
//
// Marketplace areas (Go ADR-0003 §2.4, geography slice 5): the contract of
// the Go backend's /api/admin/v1/geography/marketplace-areas. The Go backend
// is the producer; change both together.

import type { GeoJsonMultiPolygon, GeoJsonPolygon } from "./geography"

export type MarketplaceAreaState = "DRAFT" | "AUTHORIZED" | "RETIRED"

export type MarketplaceAreaBoundary = GeoJsonPolygon | GeoJsonMultiPolygon

/** What the viewer may do to the area now, computed by the server. */
export interface MarketplaceAreaActions {
  edit        : boolean
  editBoundary: boolean
  editPolicy  : boolean
  authorize   : boolean
  retire      : boolean
  delete      : boolean
}

export interface MarketplaceArea {
  id                             : string
  countryId                      : string
  country                        : { id: string; name: string; code: string }
  name                           : string
  publicName                     : string
  slug                           : string
  timezone                       : string
  boundaries                     : MarketplaceAreaBoundary | null
  state                          : MarketplaceAreaState
  outletRegistrationEnabled      : boolean
  externalPlatformDeliveryEnabled: boolean
  externalMerchantDeliveryEnabled: boolean
  authorizedAt                   : string | null
  authorizedById                 : string | null
  retiredAt                      : string | null
  retiredById                    : string | null
  createdAt                      : string
  /** The optimistic-lock version: send it back as `expectedUpdatedAt`. */
  updatedAt                      : string
  /** Present on a single-area read and on write responses. */
  actions?                       : MarketplaceAreaActions
}

export interface MarketplaceAreaList {
  items: MarketplaceArea[]
  total: number
  /** Whether this viewer may create one: the server's create rule (the write
   *  key and a GLOBAL or COUNTRY scope; a MARKET admin creates none). */
  canCreate: boolean
}

export type MarketplaceAreaRevisionAction =
  | "created" | "updated" | "boundary_changed" | "policy_changed" | "authorized" | "retired" | "deleted"

export interface MarketplaceAreaRevision {
  id       : string
  action   : MarketplaceAreaRevisionAction
  reason   : string | null
  snapshot : Record<string, unknown>
  actor    : { id: string; name: string; email: string }
  createdAt: string
}

export interface CreateMarketplaceAreaRequest {
  countryId  : string
  name       : string
  publicName : string
  slug       : string
  timezone   : string
  boundaries?: MarketplaceAreaBoundary | null
  reason?    : string
}

export interface UpdateMarketplaceAreaRequest {
  expectedUpdatedAt: string
  name?            : string
  publicName?      : string
  slug?            : string
  timezone?        : string
  reason?          : string
}

export interface SetMarketplaceAreaBoundaryRequest {
  expectedUpdatedAt: string
  /** null clears a draft's boundary; an authorized area must keep one. */
  boundaries       : MarketplaceAreaBoundary | null
  reason?          : string
}

export interface SetMarketplaceAreaPolicyRequest {
  expectedUpdatedAt               : string
  outletRegistrationEnabled?      : boolean
  externalPlatformDeliveryEnabled?: boolean
  externalMerchantDeliveryEnabled?: boolean
  reason?                         : string
}

/** authorize (reason optional) and retire (reason required). */
export interface MarketplaceAreaTransitionRequest {
  expectedUpdatedAt: string
  reason?          : string
}

export interface MarketplaceAreaOsmPreview {
  osmId      : string
  osmType    : string
  displayName: string
  boundary   : MarketplaceAreaBoundary
}

/** The refusal codes the routes return (besides VALIDATION_ERROR and NOT_FOUND). */
export type MarketplaceAreaErrorCode =
  | "AREA_OVERLAP"
  | "INVALID_GEOMETRY"
  | "BOUNDARY_REQUIRED"
  | "AREA_NOT_DRAFT"
  | "AREA_NOT_AUTHORIZED"
  | "AREA_RETIRED"
  | "AREA_NAME_TAKEN"
  | "AREA_SLUG_TAKEN"
  | "CONCURRENT_MODIFICATION"
  | "OSM_UNAVAILABLE"
