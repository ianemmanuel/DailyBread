import "server-only"
import { expireTags } from "@/lib/cache/expire"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import type { MenuContext, MenuItem, MenuItemListResult } from "@/lib/queries/menu"

/*
 * Server-side menu data access — the ONE place merchant menu endpoints are
 * called from a server component, mirroring lib/merchant/outlets.ts.
 *
 * Safe on per-merchant data for the same verified reason as outlets: Next hashes
 * the fetch headers into the Data Cache key, so one merchant's bearer token can
 * never read another's cached response.
 */

export const MENU_TAG = "merchant-menu"
export const menuItemTag = (id: string) => `merchant-menu-item-${id}`

/** After ANY menu write: the list, the meal form's context and the dish page
 *  are server-rendered from cached reads, and a change the merchant just made
 *  must show on the next render, not a minute later. Expires rather than marks
 *  stale — see lib/cache/expire.ts for why that distinction is the bug. */
export function revalidateMenuItem(itemId?: string) {
  expireTags(MENU_TAG, ...(itemId ? [menuItemTag(itemId)] : []))
}

const LIST_REVALIDATE = 60

export interface MenuListParams {
  search?   : string
  sectionId?: string
  page?     : number
  pageSize? : number
}

export async function getMenuItems(params: MenuListParams = {}): Promise<MenuItemListResult> {
  const qs = new URLSearchParams()
  if (params.search)    qs.set("search", params.search)
  if (params.sectionId) qs.set("sectionId", params.sectionId)
  qs.set("page", String(params.page ?? 1))
  qs.set("pageSize", String(params.pageSize ?? 12))

  return backendFetch<MenuItemListResult>(`/merchant/v1/menu/items?${qs}`, {
    // Image URLs in the response are short-lived signed R2 links, so this is
    // deliberately short: a longer TTL would serve dead images.
    revalidate: LIST_REVALIDATE,
    tags      : [MENU_TAG],
  })
}

export async function getMenuContext(): Promise<MenuContext> {
  return backendFetch<MenuContext>("/merchant/v1/menu/context", {
    revalidate: LIST_REVALIDATE,
    tags      : [MENU_TAG],
  })
}

/** One dish, or null when it doesn't exist / isn't this merchant's. */
export async function getMenuItem(itemId: string): Promise<MenuItem | null> {
  try {
    return await backendFetch<MenuItem>(`/merchant/v1/menu/items/${itemId}`, {
      revalidate: LIST_REVALIDATE,
      tags      : [MENU_TAG, menuItemTag(itemId)],
    })
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}
