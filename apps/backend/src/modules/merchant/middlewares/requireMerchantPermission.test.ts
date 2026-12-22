import { describe, expect, it } from "vitest"
import { requireMerchantPermission, requireOutletPermission, requireReadOrManage, memberOutletFilter } from "./requireMerchantPermission"
import { permissionsOf, type MerchantRole } from "../access/permissions"

function req(role: MerchantRole | null, scope: "ALL" | "RESTRICTED" = "ALL", outletIds: string[] = [], extra: Record<string, unknown> = {}) {
  return {
    method: "GET", params: {},
    merchant: { member: role ? { id: "m", role, permissions: permissionsOf(role), outletScope: scope, outletIds } : null },
    ...extra,
  } as any
}

function run(mw: (req: any, res: any, next: (e?: any) => void) => void, r: any) {
  let out: any = "next"
  mw(r, {}, (e?: any) => { out = e ?? "next" })
  return out === "next" ? "next" : `${out.statusCode ?? out.status} ${out.code}`
}

describe("merchant role gates (Express mirror of the Go gate)", () => {
  it("refuses a role without the permission with 403 MERCHANT_PERMISSION_DENIED", () => {
    expect(run(requireMerchantPermission("members.manage"), req("STAFF"))).toBe("403 MERCHANT_PERMISSION_DENIED")
    expect(run(requireMerchantPermission("finance.manage"), req("OUTLET_MANAGER"))).toBe("403 MERCHANT_PERMISSION_DENIED")
    expect(run(requireMerchantPermission("finance.manage"), req("MERCHANT_ADMIN"))).toBe("next")
  })

  it("an applicant with no merchant gets the state refusal", () => {
    expect(run(requireMerchantPermission("outlets.read"), req(null))).toBe("403 INVALID_MERCHANT_STATE")
  })

  it("an outlet outside a RESTRICTED member's scope is 404", () => {
    const mw = requireOutletPermission("outlets.hours.manage")
    expect(run(mw, req("OUTLET_MANAGER", "RESTRICTED", ["o1"], { params: { id: "o1" } }))).toBe("next")
    expect(run(mw, req("OUTLET_MANAGER", "RESTRICTED", ["o1"], { params: { id: "o2" } }))).toBe("404 NOT_FOUND")
    expect(run(mw, req("MERCHANT_ADMIN", "ALL", [], { params: { id: "o9" } }))).toBe("next")
  })

  it("reads and writes take different permissions", () => {
    const mw = requireReadOrManage("merchant.profile.read", "merchant.profile.manage")
    expect(run(mw, req("STAFF"))).toBe("next")
    expect(run(mw, req("STAFF", "ALL", [], { method: "PUT" }))).toBe("403 MERCHANT_PERMISSION_DENIED")
  })

  it("lists filter to a RESTRICTED member's outlets", () => {
    expect(memberOutletFilter(req("STAFF", "RESTRICTED", ["o1"]))).toEqual(["o1"])
    expect(memberOutletFilter(req("MERCHANT_ADMIN"))).toBeNull()
  })
})
