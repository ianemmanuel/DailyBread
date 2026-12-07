import { describe, it, expect } from "vitest"
import { resolvedScopeFrom, scopeContains, targetInScope, adminsInScopeWhere, type ResolvedScope } from "./admins-in-scope"
import { SYSTEM_USER_ID } from "@/constants/system"

/* The scope rule kept for the Express modules after 8F-2 (carried over from
 * delegation-policy.test.ts with the code). */

const GLOBAL: ResolvedScope = { tier: "GLOBAL", countryId: null, cityId: null }
const KE: ResolvedScope     = { tier: "COUNTRY", countryId: "ke", cityId: null }
const UG: ResolvedScope     = { tier: "COUNTRY", countryId: "ug", cityId: null }
const NBO: ResolvedScope    = { tier: "CITY", countryId: "ke", cityId: "nbo" }
const MSA: ResolvedScope    = { tier: "CITY", countryId: "ke", cityId: "msa" }
const KLA: ResolvedScope    = { tier: "CITY", countryId: "ug", cityId: "kla" }

describe("scopeContains", () => {
  it("GLOBAL contains everything, inclusive", () => {
    for (const s of [GLOBAL, KE, UG, NBO, KLA]) expect(scopeContains(GLOBAL, s)).toBe(true)
  })
  it("COUNTRY contains itself and its own cities only", () => {
    expect(scopeContains(KE, KE)).toBe(true)
    expect(scopeContains(KE, NBO)).toBe(true)
    expect(scopeContains(KE, UG)).toBe(false)
    expect(scopeContains(KE, KLA)).toBe(false)
    expect(scopeContains(KE, GLOBAL)).toBe(false)
  })
  it("CITY contains only itself", () => {
    expect(scopeContains(NBO, NBO)).toBe(true)
    expect(scopeContains(NBO, MSA)).toBe(false)
    expect(scopeContains(NBO, KE)).toBe(false)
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
    expect(resolvedScopeFrom({ isGlobal: true, countryIds: [], cityIds: [], tier: "GLOBAL" }, true)).toEqual(GLOBAL)
    expect(resolvedScopeFrom({ isGlobal: false, countryIds: ["ke"], cityIds: [], tier: "COUNTRY" }, true)).toEqual(KE)
    expect(resolvedScopeFrom({ isGlobal: false, countryIds: ["ke"], cityIds: ["nbo"], tier: "CITY" }, true)).toEqual(NBO)
    expect(resolvedScopeFrom({ isGlobal: true, countryIds: [], cityIds: [], tier: "GLOBAL" }, false)).toBeNull()
  })
})

describe("targetInScope — the one geographic eligibility rule", () => {
  it("inclusive containment; a scope-less target only from GLOBAL; a scope-less actor reaches nothing", () => {
    expect(targetInScope(GLOBAL, null)).toBe(true)
    expect(targetInScope(KE, null)).toBe(false)
    expect(targetInScope(KE, KE)).toBe(true)
    expect(targetInScope(KE, NBO)).toBe(true)
    expect(targetInScope(KE, UG)).toBe(false)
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
  it("COUNTRY reaches the country and its cities", () => {
    expect(adminsInScopeWhere(KE)).toEqual({
      id: { not: SYSTEM_USER_ID },
      scopes: { some: { OR: [{ scopeType: "COUNTRY", countryId: "ke" }, { scopeType: "CITY", city: { countryId: "ke" } }] } },
    })
  })
  it("CITY reaches its city only", () => {
    expect(adminsInScopeWhere(NBO)).toEqual({ id: { not: SYSTEM_USER_ID }, scopes: { some: { scopeType: "CITY", cityId: "nbo" } } })
  })
})
