// Frontend-local DTOs for the cities module. City list/detail/snapshot/leaderboard are
// the Go backend's (geography slice 11, /admin/v1/geography/cities); the shapes
// live in @repo/types (CityList, CityDetail, ...).

import type { CityList } from "@repo/types/admin-app"

export type CityListResult = CityList

// Minimal shape we actually read off GET /admin/v1/countries/:countryRef —
// a city detail page only needs enough to link back to the parent country.
export interface CityCountryLite {
  id    : string
  slug  : string
  name  : string
  status: string
}
