import { describe, expect, it } from "vitest"
import table from "./merchant.permissions.json"
import { hasPermission, permissionsOf } from "./permissions"

describe("merchant role table", () => {
  it("has exactly the three fixed roles", () => {
    expect(Object.keys(table).sort()).toEqual(["MERCHANT_ADMIN", "OUTLET_MANAGER", "STAFF"])
  })

  it("lets only MERCHANT_ADMIN manage members, the profile, finance and documents", () => {
    for (const p of ["members.manage", "merchant.profile.manage", "finance.manage", "documents.manage", "menu.manage"] as const) {
      expect(hasPermission("MERCHANT_ADMIN", p)).toBe(true)
      expect(hasPermission("OUTLET_MANAGER", p)).toBe(false)
      expect(hasPermission("STAFF", p)).toBe(false)
    }
  })

  it("gives OUTLET_MANAGER availability and hours, and STAFF reads, orders and sold-out", () => {
    expect(hasPermission("OUTLET_MANAGER", "outlets.availability.manage")).toBe(true)
    expect(hasPermission("OUTLET_MANAGER", "outlets.hours.manage")).toBe(true)
    expect(hasPermission("OUTLET_MANAGER", "outlets.manage")).toBe(false)
    expect(permissionsOf("STAFF")).toEqual(["listings.availability.manage", "merchant.profile.read", "orders.manage", "outlets.read"])
  })

  it("knows no OWNER or ADMIN role", () => {
    expect(hasPermission("OWNER" as never, "members.manage")).toBe(false)
    expect(hasPermission("ADMIN" as never, "members.manage")).toBe(false)
  })
})
