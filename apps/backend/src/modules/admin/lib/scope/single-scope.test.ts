import { describe, it, expect } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { deriveScopeContext, assertSingleScopeShape, isCountryWide, NO_SCOPE, type StoredScopeRow } from "./single-scope"
import { listingInScope, outletScopeWhere } from "@/modules/meals/lib/listings.rules"
import { canActDishWide, dishInReadScope } from "@/modules/meals/lib/moderation.rules"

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

describe("the derived scope, applied to Meals", () => {
  const nairobiListing = { countryId: "ke", outletId: "o-nbo" }
  const mombasaListing = { countryId: "ke", outletId: "o-mba" }
  const kampalaListing = { countryId: "ug", outletId: "o-kla" }
  const reach = { outletIds: ["o-nbo"] } // what Geography placed in Nairobi
  const of = (...rows: StoredScopeRow[]) => deriveScopeContext(rows).scope

  it("MARKET acts at the outlets placed in its market only, and never dish-wide", () => {
    const market = of(NAIROBI)
    expect(listingInScope(market, nairobiListing, reach)).toBe(true)
    expect(listingInScope(market, mombasaListing, reach)).toBe(false)
    expect(listingInScope(market, kampalaListing, reach)).toBe(false)
    expect(canActDishWide(market)).toBe(false)
  })

  it("MARKET without a resolved reach reaches nothing (never its country)", () => {
    const market = of(NAIROBI)
    expect(listingInScope(market, nairobiListing)).toBe(false)
    expect(outletScopeWhere(market)).toEqual({ id: { in: [] } })
    expect(dishInReadScope(market, { countryId: "ke", outletIds: ["o-nbo"] })).toBe(false)
  })

  it("COUNTRY acts across its country, dish-wide there, and nowhere else", () => {
    const country = of(KENYA)
    expect(listingInScope(country, mombasaListing)).toBe(true)
    expect(listingInScope(country, kampalaListing)).toBe(false)
    expect(canActDishWide(country)).toBe(true)
    expect(dishInReadScope(country, { countryId: "ug", outletIds: ["o-kla"] })).toBe(false)
  })

  it("GLOBAL acts everywhere", () => {
    const global = of(GLOBAL)
    expect(listingInScope(global, kampalaListing)).toBe(true)
    expect(canActDishWide(global)).toBe(true)
  })

  it("mixed scopes reach NOTHING — not the market, not either country, not dish-wide", () => {
    const mixed = of(KENYA, KAMPALA)
    for (const l of [nairobiListing, mombasaListing, kampalaListing]) expect(listingInScope(mixed, l, reach)).toBe(false)
    expect(dishInReadScope(mixed, { countryId: "ke", outletIds: ["o-nbo"] }, reach)).toBe(false)
    expect(outletScopeWhere(mixed)).toEqual({ id: { in: [] } })
    expect(canActDishWide(mixed)).toBe(false)
  })
})

describe("assertSingleScopeShape — what an assignment may request", () => {
  it("accepts exactly one well-formed scope", () => {
    expect(assertSingleScopeShape([{ scopeType: "GLOBAL" }])).toEqual({ scopeType: "GLOBAL" })
    expect(assertSingleScopeShape([{ scopeType: "COUNTRY", countryId: "ke" }])).toEqual({ scopeType: "COUNTRY", countryId: "ke" })
    expect(assertSingleScopeShape([{ scopeType: "MARKET", marketplaceAreaId: "nbo" }])).toEqual({ scopeType: "MARKET", marketplaceAreaId: "nbo" })
  })
  it("refuses zero or several", () => {
    expect(code(() => assertSingleScopeShape([]))).toBe("SINGLE_SCOPE_REQUIRED")
    expect(code(() => assertSingleScopeShape(undefined))).toBe("SINGLE_SCOPE_REQUIRED")
    expect(code(() => assertSingleScopeShape([{ scopeType: "COUNTRY", countryId: "ke" }, { scopeType: "MARKET", marketplaceAreaId: "kla" }])))
      .toBe("SINGLE_SCOPE_REQUIRED")
  })
  it("refuses a malformed shape, and the retired CITY tier", () => {
    expect(code(() => assertSingleScopeShape([{ scopeType: "GLOBAL", countryId: "ke" }]))).toBe("INVALID_SCOPE_SHAPE")
    expect(code(() => assertSingleScopeShape([{ scopeType: "COUNTRY" }]))).toBe("INVALID_SCOPE_SHAPE")
    expect(code(() => assertSingleScopeShape([{ scopeType: "COUNTRY", countryId: "ke", marketplaceAreaId: "nbo" }]))).toBe("INVALID_SCOPE_SHAPE")
    expect(code(() => assertSingleScopeShape([{ scopeType: "MARKET" }]))).toBe("INVALID_SCOPE_SHAPE")
    expect(code(() => assertSingleScopeShape([{ scopeType: "CITY" } as never]))).toBe("INVALID_SCOPE_SHAPE")
  })
})
