import { beforeEach, describe, expect, it, vi } from "vitest"
import { NextRequest } from "next/server"

/*
 * The catalogue proxy: each route reaches its own backend route, and every
 * write that succeeds EXPIRES the cached server reads, or the router.refresh()
 * after it would render the state from before the save.
 */

const revalidateTag = vi.fn()
vi.mock("next/cache", () => ({ revalidateTag: (...args: unknown[]) => revalidateTag(...args) }))

const { backendFetch, BackendApiError } = vi.hoisted(() => {
  class BackendApiError extends Error {
    constructor(public status: number, public code: string, message: string) { super(message) }
  }
  return { backendFetch: vi.fn(), BackendApiError }
})
vi.mock("@/lib/api/server", () => ({ backendFetch, BackendApiError }))

const call = async (path: string, method: string, params: Record<string, string> = {}, query = "", body = "{}") => {
  const route = (await import(/* @vite-ignore */ new URL(`.${path}/route.ts`, import.meta.url).href)) as Record<string, (req: NextRequest, ctx: unknown) => Promise<Response>>
  const req = new NextRequest(`http://localhost/api${query}`, method === "GET" ? { method } : { method, body })
  return route[method]!(req, { params: Promise.resolve(params) })
}

beforeEach(() => { revalidateTag.mockClear(); backendFetch.mockReset().mockResolvedValue({ id: "x" }) })

describe("catalogue proxy", () => {
  it.each([
    ["/items", "POST", {}, "/items"],
    ["/items/order", "PUT", {}, "/items/order"],
    ["/items/[itemId]", "PUT", { itemId: "i1" }, "/items/i1"],
    ["/items/[itemId]", "DELETE", { itemId: "i1" }, "/items/i1"],
    ["/items/[itemId]/status", "POST", { itemId: "i1" }, "/items/i1/status"],
    ["/items/[itemId]/offerings", "PUT", { itemId: "i1" }, "/items/i1/offerings"],
    ["/outlets/[outletId]/offerings/[offeringId]/availability", "PATCH", { outletId: "o1", offeringId: "f1" }, "/outlets/o1/offerings/f1/availability"],
    ["/modifier-groups/[groupId]", "PUT", { groupId: "g1" }, "/modifier-groups/g1"],
    ["/modifier-options/[optionId]/availability", "PATCH", { optionId: "c1" }, "/modifier-options/c1/availability"],
    ["/add-ons/[addOnId]/archive", "POST", { addOnId: "a1" }, "/add-ons/a1/archive"],
    ["/add-ons/[addOnId]/availability", "PATCH", { addOnId: "a1" }, "/add-ons/a1/availability"],
    ["/sections/[sectionId]", "PATCH", { sectionId: "s1" }, "/sections/s1"],
    ["/sections/order", "PUT", {}, "/sections/order"],
    ["/menus/[menuId]", "PUT", { menuId: "m1" }, "/menus/m1"],
    ["/menus/[menuId]/status", "POST", { menuId: "m1" }, "/menus/m1/status"],
    ["/menus/[menuId]/status/impact", "POST", { menuId: "m1" }, "/menus/m1/status/impact"],
    ["/scheduled-changes", "POST", {}, "/scheduled-changes"],
    ["/scheduled-changes/[changeId]", "DELETE", { changeId: "c1" }, "/scheduled-changes/c1"],
    ["/outlets/[outletId]/sections", "PUT", { outletId: "o1" }, "/outlets/o1/sections"],
    ["/outlets/[outletId]/offerings/[offeringId]/section", "PUT", { outletId: "o1", offeringId: "f1" }, "/outlets/o1/offerings/f1/section"],
    ["/outlets/[outletId]/modifier-options/[optionId]/availability", "PATCH", { outletId: "o1", optionId: "c1" }, "/outlets/o1/modifier-options/c1/availability"],
    ["/outlets/[outletId]/add-ons/[addOnId]/availability", "PATCH", { outletId: "o1", addOnId: "a1" }, "/outlets/o1/add-ons/a1/availability"],
  ])("%s %s reaches its route and expires the menu", async (path, method, params, target) => {
    const res = await call(path, method, params, "", '{"a":1}')
    expect(res.status).toBe(200)
    expect(backendFetch).toHaveBeenCalledWith(`/merchant/v1/catalogue${target}`, { method, body: '{"a":1}' })
    expect(revalidateTag.mock.calls).toEqual([["merchant-menu", { expire: 0 }]])
  })

  it("a read forwards its query and expires nothing", async () => {
    await call("/items", "GET", {}, "?page=2&status=DRAFT")
    expect(backendFetch).toHaveBeenCalledWith("/merchant/v1/catalogue/items?page=2&status=DRAFT", { method: "GET" })
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it("a refused write keeps its status and code, and expires nothing", async () => {
    backendFetch.mockRejectedValue(new BackendApiError(409, "CATALOGUE_CHANGED", "changed"))
    const res = await call("/items/[itemId]", "PUT", { itemId: "i1" })
    expect(res.status).toBe(409)
    expect(await res.json()).toMatchObject({ code: "CATALOGUE_CHANGED" })
    expect(revalidateTag).not.toHaveBeenCalled()
  })

  it("an id cannot reach another route", async () => {
    await call("/items/[itemId]", "GET", { itemId: "../add-ons" })
    expect(backendFetch.mock.calls[0]![0]).toBe("/merchant/v1/catalogue/items/..%2Fadd-ons")
  })
})
