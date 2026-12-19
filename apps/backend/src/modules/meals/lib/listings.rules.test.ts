import { describe, it, expect } from "vitest"
import { MealStatus as S, ProfileReviewStatus as R } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import {
  listingScopeWhere, listingInScope, listingBlockers, listingControlPatch,
  type ListingBlockerInput, type ListingControlState,
} from "./listings.rules"

const GLOBAL : AdminScopeContext = { isGlobal: true,  countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "GLOBAL" }
const KENYA  : AdminScopeContext = { isGlobal: false, countryIds: ["ke"], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }
// A MARKET scope carries no country in countryIds: its reach is the outlets
// Geography placed in its area, resolved per request (MarketReach).
const NAIROBI: AdminScopeContext = { isGlobal: false, countryIds: [], marketplaceAreaIds: ["nbo"], marketCountryId: "ke", tier: "MARKET" }
const NONE   : AdminScopeContext = { isGlobal: false, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "NONE" }
const NO_TIER: AdminScopeContext = { isGlobal: false, countryIds: ["ke"], marketplaceAreaIds: [], marketCountryId: null }
const REACH = { outletIds: ["o-nbo"] } // Geography placed o-nbo in Nairobi

const nairobi = { countryId: "ke", outletId: "o-nbo" }
const mombasa = { countryId: "ke", outletId: "o-mba" }
const kampala = { countryId: "ug", outletId: "o-kla" }

describe("listingInScope — follows the outlet", () => {
  it("global reads everything", () => {
    for (const l of [nairobi, mombasa, kampala]) expect(listingInScope(GLOBAL, l)).toBe(true)
  })
  it("country reads its country's outlets and nothing else", () => {
    expect(listingInScope(KENYA, nairobi)).toBe(true)
    expect(listingInScope(KENYA, mombasa)).toBe(true)
    expect(listingInScope(KENYA, kampala)).toBe(false)
  })
  it("market reads only the outlets placed in its market — never its country", () => {
    expect(listingInScope(NAIROBI, nairobi, REACH)).toBe(true)
    expect(listingInScope(NAIROBI, mombasa, REACH)).toBe(false)
    expect(listingInScope(NAIROBI, kampala, REACH)).toBe(false)
  })
  it("market without a resolved reach reads nothing", () => {
    for (const l of [nairobi, mombasa, kampala]) expect(listingInScope(NAIROBI, l)).toBe(false)
  })
  it("no scope (tier NONE, or a retired tier) reads nothing", () => {
    for (const l of [nairobi, mombasa, kampala]) {
      expect(listingInScope(NONE, l, REACH)).toBe(false)
      expect(listingInScope({ ...KENYA, tier: "CITY" as never }, l, REACH)).toBe(false)
    }
  })
  it("a context without a tier is treated as country tier", () => {
    expect(listingInScope(NO_TIER, mombasa)).toBe(true)
    expect(listingInScope(NO_TIER, kampala)).toBe(false)
  })
})

describe("listingScopeWhere — the same rule as a SQL clause", () => {
  it("global adds no clause", () => {
    expect(listingScopeWhere(GLOBAL)).toEqual({})
  })
  it("country narrows by the outlet merchant's country", () => {
    expect(listingScopeWhere(KENYA)).toEqual({ outlet: { merchant: { countryId: { in: ["ke"] } } } })
  })
  it("market narrows by the placed outlets, never by country", () => {
    expect(listingScopeWhere(NAIROBI, REACH)).toEqual({ outlet: { id: { in: ["o-nbo"] } } })
    expect(listingScopeWhere(NAIROBI)).toEqual({ outlet: { id: { in: [] } } })
    expect(listingScopeWhere(NONE, REACH)).toEqual({ outlet: { id: { in: [] } } })
  })

  // Agreement: evaluate the clause the way Postgres would, for these shapes,
  // and compare with listingInScope on every (scope, reach, listing) triple.
  function matches(where: ReturnType<typeof listingScopeWhere>, l: { countryId: string; outletId: string }) {
    const outlet = (where as { outlet?: { id?: { in: string[] }; merchant?: { countryId: { in: string[] } } } }).outlet
    if (!outlet) return true
    if (outlet.id && !outlet.id.in.includes(l.outletId)) return false
    if (outlet.merchant && !outlet.merchant.countryId.in.includes(l.countryId)) return false
    return true
  }
  it("agrees with listingInScope for every scope and listing", () => {
    for (const scope of [GLOBAL, KENYA, NAIROBI, NONE, NO_TIER]) {
      for (const reach of [undefined, REACH]) {
        for (const l of [nairobi, mombasa, kampala]) {
          expect(matches(listingScopeWhere(scope, reach), l)).toBe(listingInScope(scope, l, reach))
        }
      }
    }
  })
})

const clean: ListingBlockerInput = {
  removedAt  : null,
  adminStatus: S.ACTIVE,
  hiddenAt   : null,
  dish: { deletedAt: null, isArchived: false, adminStatus: S.ACTIVE, reviewStatus: R.AUTO_APPROVED, hasBlockingGroup: false },
}
const withDish = (d: Partial<ListingBlockerInput["dish"]>) => ({ ...clean, dish: { ...clean.dish, ...d } })

describe("listingBlockers — explains SELLABLE_MEAL_WHERE", () => {
  it("a clean listing has no blockers", () => {
    expect(listingBlockers(clean)).toEqual([])
    expect(listingBlockers(withDish({ reviewStatus: R.MANUALLY_APPROVED }))).toEqual([])
  })
  it("names each dish-level gate", () => {
    expect(listingBlockers(withDish({ deletedAt: new Date() }))).toEqual(["DISH_DELETED"])
    expect(listingBlockers(withDish({ isArchived: true }))).toEqual(["DISH_ARCHIVED"])
    expect(listingBlockers(withDish({ adminStatus: S.SUSPENDED }))).toEqual(["DISH_SUSPENDED"])
    expect(listingBlockers(withDish({ adminStatus: S.BANNED }))).toEqual(["DISH_BANNED"])
    expect(listingBlockers(withDish({ reviewStatus: R.FLAGGED }))).toEqual(["DISH_UNDER_REVIEW"])
    expect(listingBlockers(withDish({ reviewStatus: R.MANUALLY_REJECTED }))).toEqual(["DISH_SENT_BACK"])
    expect(listingBlockers(withDish({ hasBlockingGroup: true }))).toEqual(["OPTIONS_UNRESOLVED"])
  })
  it("names the listing-level gates", () => {
    expect(listingBlockers({ ...clean, removedAt: new Date() })).toEqual(["LISTING_REMOVED"])
    expect(listingBlockers({ ...clean, adminStatus: S.SUSPENDED })).toEqual(["LISTING_SUSPENDED"])
    expect(listingBlockers({ ...clean, hiddenAt: new Date() })).toEqual(["LISTING_HIDDEN"])
  })
  it("merchant availability is never a blocker — an 86'd dish is shown greyed out", () => {
    // ListingBlockerInput has no isAvailable at all; this pins that it stays so.
    expect(Object.keys(clean)).not.toContain("isAvailable")
  })

})

const NOW = new Date("2026-10-05T12:00:00Z")
const st = (over: Partial<ListingControlState> = {}): ListingControlState =>
  ({ adminStatus: S.ACTIVE, hidden: false, removed: false, ...over })
function refusal(fn: () => unknown): string | undefined {
  try { fn(); return undefined } catch (e) { return e instanceof ApiError ? e.code : "NOT_API_ERROR" }
}

describe("listingControlPatch — the controls write only their own columns", () => {
  it("hide / unhide touch adminHiddenAt only", () => {
    expect(listingControlPatch(st(), "hide", NOW)).toEqual({ adminHiddenAt: NOW })
    expect(listingControlPatch(st({ hidden: true }), "unhide", NOW)).toEqual({ adminHiddenAt: null })
  })
  it("suspend / reinstate touch adminStatus + its timestamp only", () => {
    expect(listingControlPatch(st(), "suspend", NOW))
      .toEqual({ adminStatus: S.SUSPENDED, adminSuspendedAt: NOW })
    expect(listingControlPatch(st({ adminStatus: S.SUSPENDED }), "reinstate", NOW))
      .toEqual({ adminStatus: S.ACTIVE, adminSuspendedAt: null })
  })
  it("no patch ever names a merchant-owned column", () => {
    const merchantColumns = ["isAvailable", "priceMinorOverride", "deletedAt", "menuItemId", "outletId"]
    const patches = [
      listingControlPatch(st(), "hide", NOW),
      listingControlPatch(st({ hidden: true }), "unhide", NOW),
      listingControlPatch(st(), "suspend", NOW),
      listingControlPatch(st({ adminStatus: S.SUSPENDED }), "reinstate", NOW),
    ]
    for (const p of patches) for (const k of Object.keys(p)) expect(merchantColumns).not.toContain(k)
  })
  it("the two controls are independent", () => {
    // Hiding a suspended listing, suspending a hidden one: both allowed.
    expect(listingControlPatch(st({ adminStatus: S.SUSPENDED }), "hide", NOW)).toEqual({ adminHiddenAt: NOW })
    expect(listingControlPatch(st({ hidden: true }), "suspend", NOW)).toEqual({ adminStatus: S.SUSPENDED, adminSuspendedAt: NOW })
  })
  it("refuses no-op and impossible moves, by name", () => {
    expect(refusal(() => listingControlPatch(st({ hidden: true }), "hide", NOW))).toBe("ALREADY_IN_STATE")
    expect(refusal(() => listingControlPatch(st(), "unhide", NOW))).toBe("ALREADY_IN_STATE")
    expect(refusal(() => listingControlPatch(st({ adminStatus: S.SUSPENDED }), "suspend", NOW))).toBe("ALREADY_IN_STATE")
    expect(refusal(() => listingControlPatch(st(), "reinstate", NOW))).toBe("INVALID_STATUS_TRANSITION")
    expect(refusal(() => listingControlPatch(st({ adminStatus: S.BANNED }), "suspend", NOW))).toBe("INVALID_STATUS_TRANSITION")
    expect(refusal(() => listingControlPatch(st({ adminStatus: S.BANNED }), "reinstate", NOW))).toBe("INVALID_STATUS_TRANSITION")
  })
  it("a removed listing cannot be taken down, but can always be restored", () => {
    expect(refusal(() => listingControlPatch(st({ removed: true }), "hide", NOW))).toBe("LISTING_REMOVED")
    expect(refusal(() => listingControlPatch(st({ removed: true }), "suspend", NOW))).toBe("LISTING_REMOVED")
    expect(refusal(() => listingControlPatch(st({ removed: true, hidden: true }), "unhide", NOW))).toBeUndefined()
    expect(refusal(() => listingControlPatch(st({ removed: true, adminStatus: S.SUSPENDED }), "reinstate", NOW))).toBeUndefined()
  })
})
