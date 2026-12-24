import "server-only"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import type { MerchantOperatingHours, MerchantOutletDetail, MerchantOutletList, OutletProfile } from "@repo/types/merchant-app"

/*
 * Server-side outlet data access — the ONE place merchant outlet endpoints are
 * called from. Pages import these instead of hand-rolling `fetch` with a raw
 * Clerk token (which the outlet pages used to do, bypassing backendFetch and
 * its error handling entirely).
 *
 * The lists are ISR-tagged so a mutation can invalidate precisely
 * (`revalidateTag`) rather than every page guessing a TTL.
 */

export const OUTLETS_TAG = "merchant-outlets"

/*
 * Outlets change on merchant action, not on a clock — a short TTL plus tag
 * invalidation keeps the list fresh without refetching on every navigation.
 *
 * Safe on per-merchant data: Next hashes the fetch headers into the Data Cache
 * key (verified in `IncrementalCache.generateCacheKey`), so one merchant's
 * bearer token can never read another's cached response. The TTL is what
 * bounds the entries a rotating Clerk token would otherwise pile up.
 */
const LIST_REVALIDATE = 60

export interface OutletListParams {
  search?: string
  status?: string
  cityId?: string
  page?  : number
  pageSize?: number
}

export async function getOutlets(params: OutletListParams = {}): Promise<MerchantOutletList> {
  const qs = new URLSearchParams()
  if (params.search) qs.set("search", params.search)
  if (params.status) qs.set("status", params.status)
  if (params.cityId) qs.set("cityId", params.cityId)
  qs.set("page", String(params.page ?? 1))
  qs.set("pageSize", String(params.pageSize ?? 12))

  return backendFetch<MerchantOutletList>(`/merchant/v1/outlets?${qs}`, { revalidate: LIST_REVALIDATE, tags: [OUTLETS_TAG] })
}

/** Distinct cities this merchant operates in — powers the list's city filter. */
export async function getOutletCities(): Promise<{ id: string; name: string }[]> {
  return backendFetch<{ id: string; name: string }[]>("/merchant/v1/outlets/cities", { revalidate: LIST_REVALIDATE, tags: [OUTLETS_TAG] })
}

/** One outlet, or null when it doesn't exist / isn't this member's. Never
 *  cached: whether it is open depends on the clock. */
export async function getOutlet(id: string): Promise<MerchantOutletDetail | null> {
  try {
    return await backendFetch<MerchantOutletDetail>(`/merchant/v1/outlets/${encodeURIComponent(id)}`)
  } catch (err) {
    // A missing outlet is a normal 404 the page turns into notFound() — not
    // an error worth crashing the render over. Anything else still throws.
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}

/** What the outlet says in place of the business profile. null: it could not be read. */
export async function getOutletProfile(id: string): Promise<OutletProfile | null> {
  return backendFetch<OutletProfile>(`/merchant/v1/outlets/${encodeURIComponent(id)}/profile`).catch(() => null)
}

/** The week outlets follow unless they set their own. */
export async function getDefaultHours(): Promise<MerchantOperatingHours> {
  return backendFetch<MerchantOperatingHours>("/merchant/v1/operating-hours")
}
