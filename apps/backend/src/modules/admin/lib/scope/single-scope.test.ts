import { describe, it, expect } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { deriveScopeContext, assertSingleScopeShape, isCountryWide, NO_SCOPE, type StoredScopeRow } from "./single-scope"

const row = (r: Partial<StoredScopeRow> & Pick<StoredScopeRow, "scopeType">): StoredScopeRow =>
  ({ countryId: null, marketplaceAreaId: null, areaCountryId: null, ...r })

const GLOBAL  = row({ scopeType: "GLOBAL" })
const KENYA   = row({ scopeType: "COUNTRY", countryId: "ke" })
const NAIROBI = row({ scopeType: "MARKET", marketplaceAreaId: "nbo", countryId: "ke", areaCountryId: "ke" })
const KAMPALA = row({ scopeType: "MARKET", marketplaceAreaId: "kla", countryId: "ug", areaCountryId: "ug" })

function code(fn: () => unknown): string | undefined {
  try { fn(); return undefined } catch (e) { return e instanceof ApiError ? e.code : "NOT_API_ERROR" }
}

describe("deriveScopeContext — exactly one well-formed scope", () => {
  it("GLOBAL, COUNTRY and MARKET each derive their own tier", () => {
    expect(deriveScopeContext([GLOBAL]).scope).toEqual({ isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "GLOBAL" })
    expect(deriveScopeContext([KENYA]).scope).toEqual({ isGlobal: false, countryIds: ["ke"], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" })
    expect(deriveScopeContext([NAIROBI]).scope).toEqual({ isGlobal: false, countryIds: [], marketplaceAreaIds: ["nbo"], marketCountryId: "ke", tier: "MARKET" })
  })

  it("a MARKET scope is never country-wide: its country is a label, countryIds is empty", () => {
    const { scope } = deriveScopeContext([NAIROBI])
    expect(scope.countryIds).toEqual([])
    expect(isCountryWide(scope)).toBe(false)
  })

  it("a MARKET row whose stored country disagrees with its area's fails closed", () => {
    const forged = row({ scopeType: "MARKET", marketplaceAreaId: "kla", countryId: "ke", areaCountryId: "ug" })
    expect(deriveScopeContext([forged])).toEqual({ scope: NO_SCOPE, valid: false })
  })

  it("the retired CITY tier is not reinterpreted — no scope", () => {
    expect(deriveScopeContext([row({ scopeType: "CITY", countryId: "ke" })])).toEqual({ scope: NO_SCOPE, valid: false })
    expect(NO_SCOPE.tier).toBe("NONE")
  })

  it("COUNTRY + MARKET is NOT a union — it fails closed to no scope", () => {
    const { scope, valid } = deriveScopeContext([KENYA, KAMPALA])
    expect(valid).toBe(false)
    expect(scope).toEqual(NO_SCOPE)
    expect(scope.countryIds).toEqual([])
    expect(scope.marketplaceAreaIds).toEqual([])
  })

  it("GLOBAL beside anything else does not become global", () => {
    expect(deriveScopeContext([GLOBAL, KENYA]).scope.isGlobal).toBe(false)
  })

  it("no rows, or a malformed row, is no scope", () => {
    expect(deriveScopeContext([]).valid).toBe(false)
    expect(deriveScopeContext([row({ scopeType: "COUNTRY" })]).valid).toBe(false)
    expect(deriveScopeContext([row({ scopeType: "COUNTRY", countryId: "ke", marketplaceAreaId: "nbo" })]).valid).toBe(false)
    expect(deriveScopeContext([row({ scopeType: "GLOBAL", countryId: "ke" })]).valid).toBe(false)
    expect(deriveScopeContext([row({ scopeType: "MARKET", marketplaceAreaId: "nbo", countryId: "ke" })]).valid).toBe(false) // area unreadable
    expect(deriveScopeContext([row({ scopeType: "MARKET", countryId: "ke", areaCountryId: "ke" })]).valid).toBe(false)
  })
})

describe("isCountryWide — an allowlist", () => {
  const ctx = (tier: AdminScopeContext["tier"], countryIds: string[] = ["ke"]): AdminScopeContext =>
    ({ isGlobal: tier === "GLOBAL", countryIds, marketplaceAreaIds: [], marketCountryId: null, tier })
  it("only GLOBAL and COUNTRY act country-wide", () => {
    expect(isCountryWide(ctx("GLOBAL", []))).toBe(true)
    expect(isCountryWide(ctx("COUNTRY"))).toBe(true)
    expect(isCountryWide(ctx("MARKET"))).toBe(false) // even if a countryId were ever present
    expect(isCountryWide(ctx("NONE"))).toBe(false)
    expect(isCountryWide({ isGlobal: false, countryIds: ["ke"], tier: "CITY" as never })).toBe(false)
  })
})
