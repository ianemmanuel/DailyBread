import "server-only"
import type { NextRequest } from "next/server"
import { expireTags } from "@/lib/cache/expire"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { ItemStatus, MenuContext, MenuItem, MenuItemListResult, MenuPricing } from "@/lib/queries/menu"

/*
 * Server-side catalogue access: the ONE place the merchant's catalogue is read
 * from a server component, and the proxy its route handlers share.
 *
 * Caching is safe on per-merchant data: Next hashes the fetch headers into the
 * Data Cache key, so one member's bearer token never reads another's response.
 * For the same reason a colleague's change does not expire MY entry, so what is
 * edited (one item) is never cached: its version has to be the current one.
 */

export const MENU_TAG = "merchant-menu"
const CATALOGUE = "/merchant/v1/catalogue"
const cached = { revalidate: 60, tags: [MENU_TAG] }

/** After ANY menu write. Expires rather than marks stale: lib/cache/expire.ts. */
export function revalidateMenu() {
  expireTags(MENU_TAG)
}

export interface MenuListParams { search?: string; status?: ItemStatus; page?: number; pageSize?: number }

export async function getMenuItems({ search, status, page = 1, pageSize = 12 }: MenuListParams = {}) {
  const qs = new URLSearchParams({ page: String(page), pageSize: String(pageSize) })
  if (search) qs.set("search", search)
  if (status) qs.set("status", status)
  return backendFetch<MenuItemListResult>(`${CATALOGUE}/items?${qs}`, cached)
}

export async function getMenuContext(): Promise<MenuContext> {
  return backendFetch<MenuContext>(`${CATALOGUE}/context`, cached)
}

/** One item, or null when it doesn't exist or isn't this merchant's. */
export async function getMenuItem(itemId: string): Promise<MenuItem | null> {
  try {
    return await backendFetch<MenuItem>(`${CATALOGUE}/items/${encodeURIComponent(itemId)}`)
  } catch (err) {
    if (err instanceof BackendApiError && err.status === 404) return null
    throw err
  }
}

/**
 * Tax, and what customers pay for these items while offers run: the Express
 * backend's. Null when it could not be read, which a screen says plainly; the
 * menu itself still works.
 */
export async function getMenuPricing(itemIds: string[] = []): Promise<MenuPricing | null> {
  const qs = itemIds.length ? `?menuItemIds=${itemIds.map(encodeURIComponent).join(",")}` : ""
  try {
    return await backendFetch<MenuPricing>(`/merchant/v1/menu-pricing${qs}`)
  } catch (err) {
    console.error("[menu] pricing could not be read", err)
    return null
  }
}

// ─── Route handlers ──────────────────────────────────────────────────────────

type Context = { params: Promise<Record<string, string>> }

/**
 * A route handler for one catalogue route. `path` names it with its parameters
 * in brackets: "/items/[itemId]". The query string is forwarded, and a write
 * that succeeds expires the cached reads.
 */
export function catalogueRoute(path: string) {
  return async (req: NextRequest, { params }: Context) => {
    const values = await params
    const target = CATALOGUE + path.replace(/\[(\w+)\]/g, (_, name: string) => encodeURIComponent(values[name]!))
    const body = req.method === "GET" ? "" : await req.text()
    const res = await proxyBackendCall(() =>
      backendFetch(target + req.nextUrl.search, { method: req.method, ...(body ? { body } : {}) }))
    if (res.ok && req.method !== "GET") revalidateMenu()
    return res
  }
}
