import { describe, it, expect } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"
import {
  assertGlobalFinanceScope,
  assertCountryInFinanceScope,
  isCountryInFinanceScope,
  assertCountryFinanceConfigScope,
} from "./scope"
import { ApiError } from "@/errors/ApiError"

const globalScope: AdminScopeContext = { isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null }
const kenyaScope: AdminScopeContext = { isGlobal: false, countryIds: ["ke-id"], marketplaceAreaIds: [], marketCountryId: null }
// A MARKET scope's country is only a label: countryIds is empty.
const nairobiMarketScope: AdminScopeContext = { isGlobal: false, countryIds: [], marketplaceAreaIds: ["nairobi-id"], marketCountryId: "ke-id", tier: "MARKET" }

describe("finance scope guards", () => {
  it("assertGlobalFinanceScope allows a global admin", () => {
    expect(() => assertGlobalFinanceScope(globalScope)).not.toThrow()
  })

  it("assertGlobalFinanceScope blocks a country-scoped admin (403 FINANCE_SCOPE_FORBIDDEN)", () => {
    try {
      assertGlobalFinanceScope(kenyaScope)
      throw new Error("expected to throw")
    } catch (err) {
      expect(err).toBeInstanceOf(ApiError)
      expect((err as ApiError).statusCode).toBe(403)
      expect((err as ApiError).code).toBe("FINANCE_SCOPE_FORBIDDEN")
    }
  })

  it("country scoping: global sees every country, country-scoped sees only its own", () => {
    expect(isCountryInFinanceScope(globalScope, "any-country")).toBe(true)
    expect(isCountryInFinanceScope(kenyaScope, "ke-id")).toBe(true)
    expect(isCountryInFinanceScope(kenyaScope, "ug-id")).toBe(false)
    expect(() => assertCountryInFinanceScope(kenyaScope, "ug-id")).toThrow(ApiError)
    expect(() => assertCountryInFinanceScope(kenyaScope, "ke-id")).not.toThrow()
  })

  it("country-config scope: a country-scoped admin may act on their own country", () => {
    expect(() => assertCountryFinanceConfigScope(globalScope, "any")).not.toThrow()
    expect(() => assertCountryFinanceConfigScope(kenyaScope, "ke-id")).not.toThrow()
    expect(() => assertCountryFinanceConfigScope(kenyaScope, "ug-id")).toThrow(ApiError)
  })

  it("a MARKET-scoped admin gets nothing country-level, even in its own country", () => {
    expect(isCountryInFinanceScope(nairobiMarketScope, "ke-id")).toBe(false)
    expect(() => assertCountryInFinanceScope(nairobiMarketScope, "ke-id")).toThrow(ApiError)
    const err = (() => { try { assertCountryFinanceConfigScope(nairobiMarketScope, "ke-id"); return null } catch (e) { return e as ApiError } })()
    expect(err).toBeInstanceOf(ApiError)
    expect(err!.statusCode).toBe(403)
    expect(err!.code).toBe("FINANCE_SCOPE_FORBIDDEN")
  })
})
