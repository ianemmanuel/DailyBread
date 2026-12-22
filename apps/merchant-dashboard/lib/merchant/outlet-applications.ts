import "server-only"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import { getMenuContext } from "@/lib/merchant/menu"
import type { City } from "@/types/outlet"
import type { OperatingFormatOption, OutletApplicationDetail, OutletApplicationSummary } from "@repo/types/merchant-app"

/*
 * Outlet applications (the Go backend's). Never cached: a reviewer changes
 * them, and no event in this app says so.
 */
export const getOutletApplications = () => backendFetch<OutletApplicationSummary[]>("/merchant/v1/outlet-applications")

/** One application, or null when it doesn't exist / isn't this merchant's. */
export async function getOutletApplication(id: string): Promise<OutletApplicationDetail | null> {
  try {
    return await backendFetch<OutletApplicationDetail>(`/merchant/v1/outlet-applications/${encodeURIComponent(id)}`)
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}

/** What the application form chooses from. The backend re-checks every choice. */
export async function getOutletFormOptions() {
  const [cities, formats, { currency }] = await Promise.all([
    backendFetch<City[]>("/merchant/v1/geography/cities"),
    backendFetch<OperatingFormatOption[]>("/merchant/v1/operating-formats"),
    getMenuContext(),
  ])
  return { cities, formats, currency }
}
