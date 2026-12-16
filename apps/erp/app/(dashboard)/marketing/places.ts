import { adminFetch } from "@/lib/api"

/*
 * The countries a hero promotion can be aimed at.
 *
 * The endpoint is already scope-aware, so a country-scoped admin gets back
 * exactly their own country. That IS the scope rule for the picker — this file
 * never has to read the session to filter, and the backend refuses an
 * out-of-scope reference anyway. (A city-tier admin may place no promotion
 * until market scopes exist; the new page says so before this list matters.)
 *
 * MARKETS ARE DELIBERATELY NOT LOADED HERE. They load on demand once a country
 * is chosen, from the backend's list of the markets this admin may use (see
 * HeroPromotionPlacement), so the page never fans out a request per country
 * and never shows Nairobi and Sydney side by side with nothing to tell them
 * apart.
 *
 * `.catch(() => [])` is used ONLY for the picker, and only because an empty
 * picker degrades to "you cannot choose a country here" rather than a broken
 * page. The promotions list itself deliberately does NOT swallow its error —
 * a failed load must never read as "there are none".
 */

export interface PlaceOption {
  id: string
  name: string
  slug: string
}

interface CountryListResponse {
  countries: PlaceOption[]
}

export async function loadScopedCountries(): Promise<PlaceOption[]> {
  return adminFetch<CountryListResponse>(
    "/admin/v1/countries?status=ACTIVE&pageSize=200",
    { next: { revalidate: 300, tags: ["active-countries"] } },
  )
    .then((r) => r.countries ?? [])
    .catch(() => [] as PlaceOption[])
}
