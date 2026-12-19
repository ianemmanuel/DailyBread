import { GeoStatus } from "../enums/geography"

/*
 * A City is a locality (Go ADR-0003 §2.3): a named place with an optional map
 * centre. It is not the market and grants nothing. The Go backend serves and
 * writes it (geography slice 11, /api/admin/v1/geography/cities); it has no
 * slug, code or timezone here, and a market's clock and boundary are the
 * MarketplaceArea's.
 */
export interface City {
    id : string
    countryId : string
    name : string
    latitude : number | null
    longitude : number | null
    status : GeoStatus
    createdByAdminId: string | null
    //* An INACTIVE city's latest deactivation, which the Go backend derives from
    //* its "city.deactivated" AuditLog row (geography slice 12, D1; the columns
    //* are gone). Null for an ACTIVE city and when the audit does not hold it.
    deactivatedByAdminId?: string | null
    deactivatedByName?    : string | null
    deactivatedAt?        : string | null
    deactivationReason?   : string | null
    outletCount?          : number
    createdAt : string
    //* The optimistic-lock version: send it back as `expectedUpdatedAt`.
    updatedAt : string
}

/** The country a city belongs to, as the city endpoints return it. */
export interface CityCountryRef { id: string; name: string; code: string; slug: string }

/** What the signed-in admin may do to this city (GLOBAL and COUNTRY write; MARKET reads its country's ACTIVE cities). */
export interface CityActions { edit: boolean; activate: boolean; deactivate: boolean }

/** GET /geography/cities/{id}, and each item of the list. */
export interface CityDetail extends City {
    country: CityCountryRef
    actions?: CityActions
}

export interface CityList {
    items     : CityDetail[]
    total     : number
    page      : number
    pageSize  : number
    totalPages: number
    /** Whether this viewer may create a city: the server's create rule (the
     *  write key and a GLOBAL or COUNTRY scope; a MARKET admin creates none). */
    canCreate : boolean
}

export interface CreateCityRequest {
    countryId : string
    name      : string
    latitude? : number
    longitude?: number
}

/** `status` is refused (use activate/deactivate); there is no timezone. */
export interface UpdateCityRequest {
  expectedUpdatedAt: string
  name?     : string
  latitude? : number
  longitude?: number
}

export interface ActivateCityRequest   { expectedUpdatedAt: string }
export interface DeactivateCityRequest { expectedUpdatedAt: string; reason: string }

//* Merchants themselves are country-scoped (MerchantAccount/MerchantApplication
//* have no cityId) — Outlet is the city-scoped entity (a merchant's physical
//* storefront in a given city). City-level "merchant presence" metrics are
//* therefore outlet counts, not merchant account counts.
export interface CityOutletSnapshot {
  outlets: {
    total     : number
    active    : number
    suspended : number
    banned    : number
  }
  documentTypes: number
}

export interface CityOutletLeaderboardEntry {
  cityId: string
  name  : string
  count : number
}
