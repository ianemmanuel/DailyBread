// Mirrors backend MerchantType / MerchantTypeCountry shapes
// (apps/backend/src/modules/admin/services/admin.merchantType.service.ts).
// MerchantTypeStatus is deliberately its own enum — ACTIVE/SUSPENDED, not the
// ACTIVE/INACTIVE GeoStatus used by Country/City — don't merge these.

export type MerchantTypeStatus = "ACTIVE" | "SUSPENDED"

export interface MerchantType {
  id: string
  name: string
  slug: string
  description: string | null
  status: MerchantTypeStatus
  createdAt: string
  _count: { countries: number }
}

export interface CountryLite {
  id: string
  name: string
  code: string
  slug: string
  status?: string
  /** ISO 4217 code (e.g. "KES") — already seeded on every Country row (packages/database's geography seed), just not previously surfaced to the frontend. See CLAUDE.md's Finance-domain currency note. */
  currency?: string
}

export interface MerchantTypeCountryLink {
  id: string
  countryId: string
  merchantTypeId: string
  status: string
  createdAt: string
  country: CountryLite
  /** Merchant accounts of this category operating in this country — see getMerchantType. */
  merchantAccountCount?: number
}

export interface MerchantTypeDetail extends MerchantType {
  countries: MerchantTypeCountryLink[]
}

// Mirrors GET /admin/v1/countries/:countryRef/merchant-types — same join row
// as MerchantTypeCountryLink, viewed from the country's side (merchantType
// instead of country).
export interface CountryMerchantTypeLink {
  id: string
  countryId: string
  merchantTypeId: string
  status: string
  createdAt: string
  merchantType: { id: string; name: string; description: string | null; status: MerchantTypeStatus }
  // Merchant accounts of this category actually operating in the country —
  // "grouped and numbered by merchant type" on /countries/[slug]/merchant-categories.
  merchantAccountCount?: number
}

// Mirrors GET /admin/v1/merchant-types — now paginated/scope-aware
// (apps/backend/src/modules/admin/services/admin.merchantType.service.ts#listMerchantTypes).
export interface MerchantTypeListResult {
  merchantTypes: MerchantType[]
  total      : number
  page       : number
  pageSize   : number
  totalPages : number
}

// Mirrors GET /admin/v1/merchant-types/:merchantTypeId/stats — real merchant-account
// counts, scope-filtered. No revenue here; revenue stays mock, see
// lib/mock/merchant-type-revenue.ts.
export interface MerchantTypeStats {
  total    : number
  active   : number
  suspended: number
}

// Mirrors the { countries, total, ... } envelope GET /admin/v1/countries now
// returns (breaking change from the old bare CountrySummaryResult[]).
export interface CountryListLite {
  countries: CountryLite[]
}

// Mirrors GET /admin/v1/merchant-types/adoption — real merchant-account counts
// grouped by category, scope-aware. Top N by count, plus an "others"
// bucket for whatever didn't make the cut (omitted entirely if every
// category fit in the top N).
export interface MerchantTypeAdoptionItem {
  merchantType: { id: string; name: string; slug: string } | null
  count: number
  percentage: number
}

export interface MerchantTypeAdoptionResult {
  total: number
  items: MerchantTypeAdoptionItem[]
  others: { count: number; percentage: number } | null
}
