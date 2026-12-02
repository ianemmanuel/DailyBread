import "server-only"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import type { MerchantMenu, MerchantMenuDetail } from "@/lib/queries/menus"

/*
 * Server-side menu reads for the pages. Uncached (backendFetch's no-store
 * default): a merchant editing a menu reads it straight back, and the list is
 * small. The backend scopes every read to the caller's own outlets.
 */
export async function getMenus(): Promise<MerchantMenu[]> {
  return backendFetch<MerchantMenu[]>("/merchant/v1/menu/menus")
}

/** One menu, or null when it does not exist or is not this merchant's. */
export async function getMenu(menuId: string): Promise<MerchantMenuDetail | null> {
  try {
    return await backendFetch<MerchantMenuDetail>(`/merchant/v1/menu/menus/${encodeURIComponent(menuId)}`)
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}
