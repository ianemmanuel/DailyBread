import { describe, it, expect } from "vitest"
import { navGroupsFor } from "./nav-links"
import { canUse } from "@/lib/merchant/access"
import table from "../../../backend/src/modules/merchant/access/merchant.permissions.json"

/*
 * Role-aware navigation (merchant PLAN 1.3). Display only: the server refuses
 * the rest. The permission table is the backend's, via its Express copy.
 */
const perms = table as Record<string, string[]>
const hrefs = (role: string | null) =>
  navGroupsFor(true, role ? perms[role] : null).flatMap((g) => g.links.map((l) => l.href))

describe("navGroupsFor with permissions", () => {
  it("MERCHANT_ADMIN sees every link, Team included", () => {
    const all = navGroupsFor(true).flatMap((g) => g.links.map((l) => l.href))
    expect(hrefs("MERCHANT_ADMIN").sort()).toEqual(all.sort())
    expect(hrefs("MERCHANT_ADMIN")).toContain("/settings/team")
  })

  it("OUTLET_MANAGER keeps orders, locations and the 86-ing pages, not the rest", () => {
    const h = hrefs("OUTLET_MANAGER")
    expect(h).toEqual(expect.arrayContaining(["/orders", "/outlets", "/meals", "/meals/options", "/meals/add-ons"]))
    for (const gone of ["/settings/team", "/settings/payouts", "/settings/documents", "/offers", "/menus", "/meals/arrange", "/meal-plans"]) {
      expect(h).not.toContain(gone)
    }
  })

  it("STAFF sees orders, locations and the menu to mark an item sold out, and edits none of it", () => {
    expect(hrefs("STAFF").sort()).toEqual([
      "/dashboard", "/orders", "/outlets", "/settings/profile", "/subscriptions", "/meals", "/meals/options", "/meals/add-ons",
    ].sort())
    expect(perms.STAFF).not.toContain("menu.manage")
  })

  it("no membership means no gated link, and a group left empty disappears", () => {
    expect(hrefs(null)).toEqual(["/dashboard"])
    expect(navGroupsFor(true, []).every((g) => g.links.length > 0)).toBe(true)
  })

  it("the setup checklist stays for anyone while the merchant cannot sell yet", () => {
    expect(navGroupsFor(false, perms.STAFF!).some((g) => g.id === "setup")).toBe(true)
  })

  it("canUse is any-of, and an unknown member holds nothing", () => {
    expect(canUse({ permissions: ["a"] }, "b", "a")).toBe(true)
    expect(canUse({ permissions: ["a"] }, "b")).toBe(false)
    expect(canUse(null, "a")).toBe(false)
    expect(canUse(null)).toBe(true)
  })
})
