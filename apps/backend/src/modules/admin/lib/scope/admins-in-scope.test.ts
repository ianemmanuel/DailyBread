import { describe, it, expect } from "vitest"
import type { AdminScopeContext } from "@repo/types/backend"
import { resolvedScopeFrom, scopeContains, targetInScope, adminsInScopeWhere, type ResolvedScope } from "./admins-in-scope"
import { SYSTEM_USER_ID } from "@/constants/system"

/* The scope rule kept for the Express modules after 8F-2 (carried over from
 * delegation-policy.test.ts with the code); MARKET replaces CITY (slice 13). */

const GLOBAL: ResolvedScope = { tier: "GLOBAL", countryId: null, marketplaceAreaId: null }
const KE: ResolvedScope     = { tier: "COUNTRY", countryId: "ke", marketplaceAreaId: null }
const UG: ResolvedScope     = { tier: "COUNTRY", countryId: "ug", marketplaceAreaId: null }
const NBO: ResolvedScope    = { tier: "MARKET", countryId: "ke", marketplaceAreaId: "nbo" }
const MSA: ResolvedScope    = { tier: "MARKET", countryId: "ke", marketplaceAreaId: "msa" }
const KLA: ResolvedScope    = { tier: "MARKET", countryId: "ug", marketplaceAreaId: "kla" }

const ctx = (over: Partial<AdminScopeContext>): AdminScopeContext =>
  ({ isGlobal: false, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, ...over })

describe("scopeContains", () => {
  it("GLOBAL contains everything, inclusive", () => {
    for (const s of [GLOBAL, KE, UG, NBO, KLA]) expect(scopeContains(GLOBAL, s)).toBe(true)
  })
  it("COUNTRY contains itself and its own markets only", () => {
    expect(scopeContains(KE, KE)).toBe(true)
    expect(scopeContains(KE, NBO)).toBe(true)
    expect(scopeContains(KE, UG)).toBe(false)
    expect(scopeContains(KE, KLA)).toBe(false)
    expect(scopeContains(KE, GLOBAL)).toBe(false)
  })
  it("MARKET contains only itself — never its country, never a sibling market", () => {
    expect(scopeContains(NBO, NBO)).toBe(true)
    expect(scopeContains(NBO, MSA)).toBe(false)
    expect(scopeContains(NBO, KE)).toBe(false)
    expect(scopeContains(NBO, GLOBAL)).toBe(false)
  })
  it("a missing id never matches", () => {
    expect(scopeContains({ tier: "MARKET", countryId: "ke", marketplaceAreaId: null }, { tier: "MARKET", countryId: "ke", marketplaceAreaId: null })).toBe(false)
    expect(scopeContains({ tier: "COUNTRY", countryId: null, marketplaceAreaId: null }, { tier: "COUNTRY", countryId: null, marketplaceAreaId: null })).toBe(false)
  })
  it("an unknown tier contains nothing", () => {
    expect(scopeContains({ tier: "CITY" as never, countryId: "ke", marketplaceAreaId: null }, NBO)).toBe(false)
  })
  it("strict containment excludes peers at the same tier", () => {
    expect(scopeContains(GLOBAL, GLOBAL, true)).toBe(false)
    expect(scopeContains(GLOBAL, KE, true)).toBe(true)
    expect(scopeContains(KE, KE, true)).toBe(false)
    expect(scopeContains(KE, NBO, true)).toBe(true)
    expect(scopeContains(NBO, NBO, true)).toBe(false)
  })
})

describe("resolvedScopeFrom", () => {
  it("maps each well-formed context and refuses an invalid one", () => {
    expect(resolvedScopeFrom(ctx({ isGlobal: true, tier: "GLOBAL" }), true)).toEqual(GLOBAL)
    expect(resolvedScopeFrom(ctx({ countryIds: ["ke"], tier: "COUNTRY" }), true)).toEqual(KE)
    expect(resolvedScopeFrom(ctx({ marketplaceAreaIds: ["nbo"], marketCountryId: "ke", tier: "MARKET" }), true)).toEqual(NBO)
    expect(resolvedScopeFrom(ctx({ isGlobal: true, tier: "GLOBAL" }), false)).toBeNull()
  })
  it("fails closed on a tier it does not name, or a market without its area", () => {
    expect(resolvedScopeFrom(ctx({ tier: "NONE" }), true)).toBeNull()
    expect(resolvedScopeFrom(ctx({ countryIds: ["ke"], tier: "CITY" as never }), true)).toBeNull()
    expect(resolvedScopeFrom(ctx({ marketCountryId: "ke", tier: "MARKET" }), true)).toBeNull()
  })
})

describe("targetInScope — the one geographic eligibility rule", () => {
  it("inclusive containment; a scope-less target only from GLOBAL; a scope-less actor reaches nothing", () => {
    expect(targetInScope(GLOBAL, null)).toBe(true)
    expect(targetInScope(KE, null)).toBe(false)
    expect(targetInScope(KE, KE)).toBe(true)
    expect(targetInScope(KE, NBO)).toBe(true)
    expect(targetInScope(KE, UG)).toBe(false)
    expect(targetInScope(NBO, KE)).toBe(false)
    expect(targetInScope(null, NBO)).toBe(false)
  })
})

describe("adminsInScopeWhere", () => {
  it("no scope reaches no one", () => {
    expect(adminsInScopeWhere(null)).toEqual({ id: { in: [] } })
  })
  it("GLOBAL reaches everyone but the system user", () => {
    expect(adminsInScopeWhere(GLOBAL)).toEqual({ id: { not: SYSTEM_USER_ID } })
  })
  it("COUNTRY reaches the country and its markets (a market row's country is its area's, by FK)", () => {
    expect(adminsInScopeWhere(KE)).toEqual({
      id: { not: SYSTEM_USER_ID },
      scopes: { some: { scopeType: { in: ["COUNTRY", "MARKET"] }, countryId: "ke" } },
    })
  })
  it("MARKET reaches its own market only", () => {
    expect(adminsInScopeWhere(NBO)).toEqual({ id: { not: SYSTEM_USER_ID }, scopes: { some: { scopeType: "MARKET", marketplaceAreaId: "nbo" } } })
  })
  it("a scope missing its id reaches no one", () => {
    expect(adminsInScopeWhere({ tier: "MARKET", countryId: "ke", marketplaceAreaId: null })).toEqual({ id: { in: [] } })
    expect(adminsInScopeWhere({ tier: "COUNTRY", countryId: null, marketplaceAreaId: null })).toEqual({ id: { in: [] } })
  })
})
