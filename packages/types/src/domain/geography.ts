import {
  BoundarySource,
  GeoStatus,
  ZoneLevel,
  ZoneOperationalStatus,
  MarketSignalType,
  MarketSignalStatus,
} from "../enums/geography"


//* GeoJSON types (subset of RFC 7946)
export interface GeoJsonPolygon {
  type : "Polygon"
  coordinates: [number, number][][]
}

export interface GeoJsonMultiPolygon {
  type : "MultiPolygon"
  coordinates: [number, number][][][]
}

export interface BoundingBox {
  north: number
  south: number
  east : number
  west : number
}


export interface GeoPoint {
  latitude : number
  longitude: number
}


//* ─── Operational Zone ────────────────────────────────────────────────────────
//* The operational-policy container inside a city (Merchant → Outlet → Zone →
//* City). `level` = capability ladder, `operationalStatus` = running vs paused,
//* `status` = record lifecycle. See schema.prisma's Zone model and the
//* geographic-operations review doc.

export type ZoneBoundary = GeoJsonPolygon | GeoJsonMultiPolygon

export interface Zone {
  id                           : string
  cityId                       : string
  name                         : string
  boundaries                   : ZoneBoundary
  level                        : ZoneLevel
  levelChangedAt               : string | null
  levelChangedByAdminId        : string | null
  levelChangeReason            : string | null
  operationalStatus            : ZoneOperationalStatus
  operationalStatusReason      : string | null
  operationalStatusChangedAt   : string | null
  operationalStatusChangedById : string | null
  pausedUntil                  : string | null
  status                       : GeoStatus
  createdByAdminId             : string | null
  createdAt                    : string
  updatedAt                    : string
  _count?                      : { outlets: number }
}

export type ZoneListItem = Zone

//* Structural capability flags derived purely from a ZoneLevel. The single
//* source of truth for the mapping is ZONE_CAPABILITIES in @repo/geo — this
//* interface only names the shape.
export interface ZoneCapabilityFlags {
  canRegisterOutlet          : boolean
  canListOnDemand            : boolean
  canSelfDeliverOnDemand     : boolean
  canPlatformDeliverOnDemand : boolean
  canOfferMealPlans          : boolean
}

//* Full resolution of a location (or an outlet's assigned zone) against the
//* operational geography. Returned by resolveCapabilities() in @repo/geo.
export interface ResolvedCapabilities extends ZoneCapabilityFlags {
  //* Whether the city has an operational boundary polygon at all (distinct
  //* from being outside it).
  boundaryConfigured : boolean
  withinCityBoundary : boolean
  cityActive         : boolean
  zoneId             : string | null
  zoneName           : string | null
  //* The matched zone's raw level, or null when no zone matched.
  level              : ZoneLevel | null
  //* What actually applies: the zone's level, REGISTRATION_ONLY when inside the
  //* boundary but unzoned, or null when outside the boundary entirely.
  effectiveLevel     : ZoneLevel | null
  operationalStatus  : ZoneOperationalStatus | null
  //* Structural capability permits it AND operationalStatus is ACTIVE AND the
  //* zone + city records are live.
  isOperational      : boolean

  //* Live capabilities (structural flag AND isOperational).
  canAcceptOnDemandOrders : boolean
  canAcceptMealPlanOrders : boolean

  //* Human-readable explanation of the binding constraint.
  reason : string
}

export interface CreateZoneRequest {
  //* OPERATIONAL name — how the team refers to this zone internally.
  name       : string
  //* CUSTOMER-FACING name. Required: the storefront names the areas it
  //* covers, and an optional field with a fallback to `name` would silently
  //* publish ops vocabulary, which is the failure this column exists to end.
  publicName : string
  boundary   : ZoneBoundary
  //* Defaults to REGISTRATION_ONLY server-side when omitted.
  level?     : ZoneLevel
}

export interface UpdateZoneRequest {
  name?       : string
  publicName? : string
  boundary?   : ZoneBoundary
}

export interface SetZoneLevelRequest {
  level  : ZoneLevel
  //* Required — the promotion/demotion rationale (order density hit a
  //* threshold, retreating after a failed pilot, …). Written to the audit log.
  reason : string
}

export interface SetZoneOperationalStatusRequest {
  operationalStatus : ZoneOperationalStatus
  reason?           : string
  //* ISO timestamp — the planned-resume hint for MAINTENANCE. Null clears it.
  pausedUntil?      : string | null
}


//* ─── Market signals ──────────────────────────────────────────────────────────

export interface MarketSignal {
  id                : string
  type              : MarketSignalType
  cityId            : string
  zoneId            : string | null
  zoneName          : string | null
  latitude          : number
  longitude         : number
  withinCityBoundary: boolean
  merchantAccountId   : string | null
  contactName       : string | null
  contactEmail      : string | null
  contactPhone      : string | null
  note              : string | null
  source            : string | null
  status            : MarketSignalStatus
  reviewedByAdminId : string | null
  reviewedAt        : string | null
  createdAt         : string
}

//* One area's supply/demand tallies (OPEN signals only).
export interface MarketSignalBucket {
  merchantInterest  : number
  customerInterest: number
}

export interface MarketSignalZoneRow extends MarketSignalBucket {
  zoneId           : string
  zoneName         : string
  level            : ZoneLevel
  operationalStatus: ZoneOperationalStatus
}

export interface CityMarketSignalSummary {
  cityId : string
  totals : MarketSignalBucket & { open: number; actioned: number; dismissed: number }
  byZone : MarketSignalZoneRow[]
  unzonedInsideBoundary: MarketSignalBucket
  outsideBoundary      : MarketSignalBucket
}

export interface MarketSignalListResult {
  signals   : MarketSignal[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

export interface CreateMarketSignalRequest {
  type        : MarketSignalType
  latitude    : number
  longitude   : number
  contactName? : string
  contactEmail?: string
  contactPhone?: string
  note?        : string
}

export interface UpdateMarketSignalStatusRequest {
  status: MarketSignalStatus
}



//* The merchant's coverage and placement, and the ERP's view of where an
//* outlet sits, are the Go backend's since geography slice 9: see
//* MerchantCoverage, MerchantPlacement (geography-evaluation.ts) and
//* OutletGeography (merchant.ts).
