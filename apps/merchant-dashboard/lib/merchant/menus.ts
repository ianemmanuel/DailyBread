import "server-only"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import type { MerchantMenu, OutletMenu, ScheduledChangeList, ScheduledStatus } from "@/lib/queries/menus"

/*
 * Server-side reads of menus, scheduled changes and one outlet's catalogue.
 * Never cached: each is edited where it is shown, so its version has to be the
 * current one. The backend scopes every read to the member's own outlets.
 */
const CATALOGUE = "/merchant/v1/catalogue"

/** Null when it does not exist or is not this member's to see. */
async function orNull<T>(read: Promise<T>): Promise<T | null> {
  try {
    return await read
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}

export const getMenus = async () => (await backendFetch<{ menus: MerchantMenu[] }>(`${CATALOGUE}/menus`)).menus

export const getMenu = (menuId: string) => orNull(backendFetch<MerchantMenu>(`${CATALOGUE}/menus/${encodeURIComponent(menuId)}`))

export const getOutletMenu = (outletId: string) => orNull(backendFetch<OutletMenu>(`${CATALOGUE}/outlets/${encodeURIComponent(outletId)}/menu`))

/** The newest change that could not happen. A page is never lost for want of it. */
export const getLatestFailedChange = () =>
  getScheduledChanges({ status: "FAILED", pageSize: 1 }).then((l) => l.scheduledChanges[0], () => undefined)

export const getScheduledChanges = ({ status, page = 1, pageSize = 20 }: { status?: ScheduledStatus; page?: number; pageSize?: number } = {}) =>
  backendFetch<ScheduledChangeList>(`${CATALOGUE}/scheduled-changes?${new URLSearchParams({ page: String(page), pageSize: String(pageSize), ...(status ? { status } : {}) })}`)
