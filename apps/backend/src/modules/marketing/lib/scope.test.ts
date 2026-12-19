import { describe, expect, it } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { assertPromotionScope, canManagePromotion } from "./scope"

/*
 * The MARKET rule (geography slice 13): GLOBAL any market, COUNTRY the
 * markets of its own country, MARKET exactly its own area — matched by id.
 */

const KE = "11111111-1111-4111-8111-111111111111"
const AU = "22222222-2222-4222-8222-222222222222"
const NAIROBI_MARKET = { marketplaceAreaId: "area-nairobi", countryId: KE }

const global: AdminScopeContext = { isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "GLOBAL" }
const kenya: AdminScopeContext = { isGlobal: false, countryIds: [KE], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }
const australia: AdminScopeContext = { isGlobal: false, countryIds: [AU], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }
/* A market admin of the Nairobi area: no country in countryIds. */
const nairobiMarket: AdminScopeContext = {
  isGlobal: false,
  countryIds: [],
  marketplaceAreaIds: ["area-nairobi"],
  marketCountryId: KE,
  tier: "MARKET",
}
const MOMBASA_MARKET = { marketplaceAreaId: "area-mombasa", countryId: KE }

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

  it("lets a market admin place one in their own market only", () => {
    expect(refusal(() => assertPromotionScope(nairobiMarket, "MARKET", NAIROBI_MARKET))).toBeNull()
    expect(refusal(() => assertPromotionScope(nairobiMarket, "MARKET", MOMBASA_MARKET))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    // the same area id under another country is not theirs (fails closed)
    expect(refusal(() => assertPromotionScope(nairobiMarket, "MARKET", { marketplaceAreaId: "area-nairobi", countryId: AU })))
      .toBe("403 MARKETING_SCOPE_FORBIDDEN")
  })

  it("refuses every market to no scope, and to a retired tier", () => {
    const none: AdminScopeContext = { ...nairobiMarket, marketplaceAreaIds: [], marketCountryId: null, tier: "NONE" }
    expect(refusal(() => assertPromotionScope(none, "MARKET", NAIROBI_MARKET))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    const city = { ...kenya, tier: "CITY" as never }
    expect(refusal(() => assertPromotionScope(city, "MARKET", NAIROBI_MARKET))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(city, "COUNTRY", { marketplaceAreaId: null, countryId: KE }))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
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
    expect(refusal(() => assertPromotionScope(nairobiMarket, "COUNTRY", kenyaWide))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(nairobiMarket, "GLOBAL", everywhere))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
    expect(refusal(() => assertPromotionScope(global, "GLOBAL", everywhere))).toBeNull()
    expect(refusal(() => assertPromotionScope(kenya, "GLOBAL", everywhere))).toBe("403 MARKETING_SCOPE_FORBIDDEN")
  })

  it("canManagePromotion agrees with the guard for every tier", () => {
    for (const scope of [global, kenya, australia, nairobiMarket]) {
      for (const target of [NAIROBI_MARKET, MOMBASA_MARKET]) {
        const allowed = refusal(() => assertPromotionScope(scope, "MARKET", target)) === null
        expect(canManagePromotion(scope, "MARKET", target)).toBe(allowed)
      }
    }
  })
})
