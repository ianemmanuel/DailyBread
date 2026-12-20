import { describe, expect, it, vi } from "vitest"
import express from "express"
import type { AddressInfo } from "node:net"

/*
 * Regression: an OUTLET_MANAGER takes a dish off at its outlet (86-ing) without
 * menu.manage. The two availability routes carry listings.availability.manage;
 * every other menu write still needs menu.manage; a RESTRICTED member's reach
 * is passed down so a meal at another outlet is 404 (menu.service).
 */
vi.mock("@/modules/meals/controllers/meals.merchant.controller", () => {
  const ok = (name: string): express.RequestHandler => (_req, res) =>
    res.json({ handler: name, outletIds: (res.locals as { outletIds?: unknown }).outletIds ?? null })
  const names = [
    "menuItemHandlers", "handleGetMenuContext", "handleListMenuSections", "handleCreateMenuSection", "handlePresignMealImage",
    "handleDiscardMealImage", "handleSetMenuItemArchived", "handleDeleteMenuItem", "handleListModifierGroups",
    "handleGetModifierGroup", "handleRetiredModifierGroupWrite", "handleListMenus", "handleListOutletMealsForMenu", "handleGetMenu",
    "handleCreateMenu", "handleUpdateMenu", "handleRenameMenuSection", "handleDeleteMenuSection", "handleReorderMenuSections",
    "handleReorderMenuItems",
  ]
  const out: Record<string, unknown> = {
    handleSetMealAvailability: ok("meal"),
    handleSetModifierOptionAvailability: ok("option"),
    menuItemHandlers: () => ({ handleListMenuItems: ok("x"), handleGetMenuItem: ok("x"), handleCreateMenuItem: ok("create"), handleUpdateMenuItem: ok("x") }),
  }
  for (const n of names) out[n] ??= ok(n)
  return out
})

const { createMealsMerchantRouter, createMealsAvailabilityRouter } = await import("@/modules/meals")
const { requireMerchantPermission, requireReadOrManage, memberOutletFilter, requireAllOutlets } = await import("./index")
const { permissionsOf } = await import("../access/permissions")

function app(member: { role: any; outletScope: "ALL" | "RESTRICTED"; outletIds: string[] }) {
  const a = express()
  a.use(express.json())
  a.use((req, _res, next) => { (req as any).merchant = { member: { id: "m", permissions: permissionsOf(member.role), ...member } }; next() })
  a.use("/menu", createMealsAvailabilityRouter({
    gate: requireMerchantPermission("listings.availability.manage"), outletIds: memberOutletFilter, allOutlets: requireAllOutlets,
  }))
  a.use("/menu", requireReadOrManage("outlets.read", "menu.manage"), createMealsMerchantRouter({ offerPreview: (() => null) as any }))
  a.use((err: any, _req: any, res: any, _next: any) => res.status(err.statusCode ?? 500).json({ code: err.code }))
  return a
}

async function call(member: Parameters<typeof app>[0], method: string, path: string) {
  const server = app(member).listen(0)
  try {
    const { port } = server.address() as AddressInfo
    const r = await fetch(`http://127.0.0.1:${port}${path}`, { method, headers: { "content-type": "application/json" }, body: method === "GET" ? undefined : "{}" })
    return { status: r.status, body: await r.json() as any }
  } finally { server.close() }
}

describe("menu availability gate", () => {
  const manager = { role: "OUTLET_MANAGER", outletScope: "ALL" as const, outletIds: [] }

  it("an OUTLET_MANAGER may 86 a meal", async () => {
    const r = await call(manager, "PATCH", "/menu/meals/m1/availability")
    expect(r.status).toBe(200)
    expect(r.body.handler).toBe("meal")
  })

  it("but may not edit the menu", async () => {
    expect((await call(manager, "POST", "/menu/items")).body.code).toBe("MERCHANT_PERMISSION_DENIED")
    expect((await call(manager, "DELETE", "/menu/items/i1")).status).toBe(403)
    expect((await call(manager, "PUT", "/menu/menus/x")).status).toBe(403)
  })

  it("STAFF may not 86 anything", async () => {
    const staff = { role: "STAFF", outletScope: "ALL" as const, outletIds: [] }
    expect((await call(staff, "PATCH", "/menu/meals/m1/availability")).status).toBe(403)
    expect((await call(staff, "PATCH", "/menu/modifier-options/o1/availability")).status).toBe(403)
  })

  it("a MERCHANT_ADMIN may do both", async () => {
    const admin = { role: "MERCHANT_ADMIN", outletScope: "ALL" as const, outletIds: [] }
    expect((await call(admin, "PATCH", "/menu/meals/m1/availability")).status).toBe(200)
    expect((await call(admin, "POST", "/menu/items")).status).toBe(200)
  })

  it("a RESTRICTED manager's outlets are passed to the service; an all-outlet option is refused", async () => {
    const restricted = { role: "OUTLET_MANAGER", outletScope: "RESTRICTED" as const, outletIds: ["o1"] }
    expect((await call(restricted, "PATCH", "/menu/meals/m1/availability")).body.outletIds).toEqual(["o1"])
    expect((await call(manager, "PATCH", "/menu/meals/m1/availability")).body.outletIds).toBeNull()
    expect((await call(restricted, "PATCH", "/menu/modifier-options/o1/availability")).status).toBe(403)
    expect((await call(manager, "PATCH", "/menu/modifier-options/o1/availability")).status).toBe(200)
  })
})
