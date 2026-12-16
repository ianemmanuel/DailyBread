import { describe, expect, it } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { assertPromotionScope, canManagePromotion } from "./scope"

/*
 * The interim MARKET rule (until admin market scopes, geography slice 13):
 * GLOBAL any market, COUNTRY the markets of its own country, CITY none —
 * a City scope is never read as a market scope.
 */

const KE = "11111111-1111-4111-8111-111111111111"
const AU = "22222222-2222-4222-8222-222222222222"
const NAIROBI_MARKET = { marketplaceAreaId: "area-nairobi", countryId: KE }

const global: AdminScopeContext = { isGlobal: true, countryIds: [], cityIds: [], tier: "GLOBAL" }
const kenya: AdminScopeContext = { isGlobal: false, countryIds: [KE], cityIds: [], tier: "COUNTRY" }
const australia: AdminScopeContext = { isGlobal: false, countryIds: [AU], cityIds: [], tier: "COUNTRY" }
/* A city admin in Kenya: their city's country is folded into countryIds. */
const nairobiCity: AdminScopeContext = {
  isGlobal: false,
  countryIds: [KE],
  cityIds: ["city-nairobi"],
  tier: "CITY",
}

function refusal(run: () => void): string | null {
  try {
    run()
    return null
  } catch (err) {
    return err instanceof ApiError ? `${err.statusCode} ${err.code}` : String(err)
  }
}

describe("market promotion scope", () => {
  it("lets a global admin place a promotion in any market", () => {
    expect(refusal(() => assertPromotionScope(global, "MARKET", NAIROBI_MARKET))).toBeNull()
  })

  it("lets a country admin place one in a market of their own country", () => {
    expect(refusal(() => assertPromotionScope(kenya, "MARKET", NAIROBI_MARKET))).toBeNull()
  })

  it("refuses a country admin another country's market", () => {
    expect(refusal(() => assertPromotionScope(australia, "MARKET", NAIROBI_MARKET))).toBe(
      "403 MARKETING_SCOPE_FORBIDDEN",
    )
  })

  it("refuses a city-tier admin every market, even in their own country", () => {
    expect(refusal(() => assertPromotionScope(nairobiCity, "MARKET", NAIROBI_MARKET))).toBe(
      "403 MARKETING_SCOPE_FORBIDDEN",
    )
  })

  it("refuses a market with no country to anyone but a global admin", () => {
    const orphan = { marketplaceAreaId: "area-x", countryId: null }
    expect(refusal(() => assertPromotionScope(kenya, "MARKET", orphan))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(global, "MARKET", orphan))).toBeNull()
  })

  it("keeps the COUNTRY and GLOBAL rules unchanged", () => {
    const kenyaWide = { marketplaceAreaId: null, countryId: KE }
    const everywhere = { marketplaceAreaId: null, countryId: null }
    expect(refusal(() => assertPromotionScope(kenya, "COUNTRY", kenyaWide))).toBeNull()
    expect(refusal(() => assertPromotionScope(australia, "COUNTRY", kenyaWide))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(nairobiCity, "COUNTRY", kenyaWide))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(global, "GLOBAL", everywhere))).toBeNull()
    expect(refusal(() => assertPromotionScope(kenya, "GLOBAL", everywhere))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
  })

  it("canManagePromotion agrees with the guard for every tier", () => {
    for (const scope of [global, kenya, australia, nairobiCity]) {
      const allowed = refusal(() => assertPromotionScope(scope, "MARKET", NAIROBI_MARKET)) === null
      expect(canManagePromotion(scope, "MARKET", NAIROBI_MARKET)).toBe(allowed)
    }
  })
})
