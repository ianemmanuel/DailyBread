import { describe, it, expect } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"
import { outletScopeWhere } from "./outletScope"

const base = { isGlobal: false, countryIds: [], marketplaceAreaIds: [], marketCountryId: null }
const KENYA: AdminScopeContext = { ...base, countryIds: ["ke"], tier: "COUNTRY" }
// A MARKET scope carries no country in countryIds: its reach is the outlets
// Geography placed in its area, resolved per request (MarketReach).
const NAIROBI: AdminScopeContext = { ...base, marketplaceAreaIds: ["nbo"], marketCountryId: "ke", tier: "MARKET" }
const NOTHING = { id: { in: [] } }

describe("outletScopeWhere", () => {
  it("GLOBAL is not narrowed", () => {
    expect(outletScopeWhere({ ...base, isGlobal: true, tier: "GLOBAL" })).toBeNull()
  })
  it("COUNTRY narrows by the outlet merchant's country, a context without a tier the same", () => {
    const clause = { merchant: { countryId: { in: ["ke"] } } }
    expect(outletScopeWhere(KENYA)).toEqual(clause)
    expect(outletScopeWhere({ ...KENYA, tier: undefined })).toEqual(clause)
  })
  it("MARKET narrows by the placed outlets, never by country, and without a reach has nothing", () => {
    expect(outletScopeWhere(NAIROBI, { outletIds: ["o-nbo"] })).toEqual({ id: { in: ["o-nbo"] } })
    expect(outletScopeWhere(NAIROBI)).toEqual(NOTHING)
  })
  it("NONE and a retired tier have nothing", () => {
    expect(outletScopeWhere({ ...base, tier: "NONE" })).toEqual(NOTHING)
    expect(outletScopeWhere({ ...KENYA, tier: "CITY" as never })).toEqual(NOTHING)
  })
})
