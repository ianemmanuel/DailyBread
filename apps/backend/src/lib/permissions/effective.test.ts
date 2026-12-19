import { describe, it, expect } from "vitest"
import { effectivePermissionKeys, effectivelyHoldsWhere, resolveAdminScope, rolePoolKeys, type PermissionSubject } from "./effective"
import { ROLE_SCOPE_RULES } from "./scope-rules"

/*
 * The ONE definition of effective permissions (RBAC Phase 2). The request
 * chain, delegation and every capability query use it; these tests pin the
 * rule itself.
 */

const perm = (key: string, isActive = true) => ({ permission: { key, isActive } })
const AUTHORIZED = new Date("2026-12-01T00:00:00.000Z")
const area = (over: Partial<{ countryId: string; authorizedAt: Date | null; retiredAt: Date | null }> = {}) =>
  ({ countryId: "ke", authorizedAt: AUTHORIZED, retiredAt: null, ...over })
const GLOBAL  = [{ scopeType: "GLOBAL" as const, countryId: null, marketplaceAreaId: null }]
const KENYA   = [{ scopeType: "COUNTRY" as const, countryId: "ke", marketplaceAreaId: null }]
const NAIROBI_ROW = { scopeType: "MARKET" as const, countryId: "ke", marketplaceAreaId: "nbo", marketplaceArea: area() as ReturnType<typeof area> | null | undefined }
const NAIROBI = [NAIROBI_ROW]

function subject(over: Partial<PermissionSubject> = {}): PermissionSubject {
  return {
    status     : "active",
    role       : { name: "merchant_ops", permissions: [perm("merchants:meals:read"), perm("merchants:meals:moderate")] },
    permissions: [perm("merchants:meals:read"), perm("merchants:meals:moderate")],
    scopes     : KENYA,
    ...over,
  }
}

describe("effectivePermissionKeys", () => {
  it("is the active grants inside the current role pool", () => {
    expect(effectivePermissionKeys(subject())).toEqual(["merchants:meals:read", "merchants:meals:moderate"])
  })

  it("ignores a stale grant outside the role's CURRENT pool", () => {
    const s = subject({ permissions: [perm("merchants:meals:read"), perm("customers:accounts:suspend")] })
    expect(effectivePermissionKeys(s)).toEqual(["merchants:meals:read"])
  })

  it("ignores a grant whose permission definition is inactive — and a pool entry that is", () => {
    expect(effectivePermissionKeys(subject({ permissions: [perm("merchants:meals:read", false)] }))).toEqual([])
    const inactivePool = subject({ role: { name: "merchant_ops", permissions: [perm("merchants:meals:read", false)] }, permissions: [perm("merchants:meals:read")] })
    expect(effectivePermissionKeys(inactivePool)).toEqual([])
  })

  it("never treats pool membership as a grant", () => {
    expect(effectivePermissionKeys(subject({ permissions: [] }))).toEqual([])
  })

  it("gives nothing to a role-less admin, even with grant rows", () => {
    expect(effectivePermissionKeys(subject({ role: null }))).toEqual([])
  })

  it("gives nothing to an account that is not active", () => {
    for (const status of ["pending", "invited", "suspended", "deactivated"]) {
      expect(effectivePermissionKeys(subject({ status }))).toEqual([])
    }
  })

  it("gives nothing for a missing, doubled, malformed or role-incompatible scope", () => {
    expect(effectivePermissionKeys(subject({ scopes: [] }))).toEqual([])
    expect(effectivePermissionKeys(subject({ scopes: [...KENYA, ...NAIROBI] }))).toEqual([])
    expect(effectivePermissionKeys(subject({ scopes: [{ scopeType: "COUNTRY", countryId: null, marketplaceAreaId: null }] }))).toEqual([])
    expect(effectivePermissionKeys(subject({ scopes: [{ scopeType: "MARKET", countryId: "ke", marketplaceAreaId: "nbo", marketplaceArea: null }] }))).toEqual([])
    // the retired CITY tier is not reinterpreted
    expect(effectivePermissionKeys(subject({ scopes: [{ scopeType: "CITY", countryId: "ke", marketplaceAreaId: null }] }))).toEqual([])
    // identity_admin may not be MARKET; super_admin must be GLOBAL
    const identity = { name: "identity_admin", permissions: [perm("admin_users:profiles:read")] }
    expect(effectivePermissionKeys(subject({ role: identity, permissions: [perm("admin_users:profiles:read")], scopes: NAIROBI }))).toEqual([])
    const sup = { name: "super_admin", permissions: [perm("merchants:meals:read")] }
    expect(effectivePermissionKeys(subject({ role: sup, permissions: [perm("merchants:meals:read")], scopes: KENYA }))).toEqual([])
    expect(effectivePermissionKeys(subject({ role: sup, permissions: [perm("merchants:meals:read")], scopes: GLOBAL }))).toEqual(["merchants:meals:read"])
    // an unknown role has no scope rule, so no valid scope
    expect(effectivePermissionKeys(subject({ role: { name: "made_up", permissions: [perm("merchants:meals:read")] } }))).toEqual([])
  })

  it("de-duplicates", () => {
    expect(effectivePermissionKeys(subject({ permissions: [perm("merchants:meals:read"), perm("merchants:meals:read")] }))).toEqual(["merchants:meals:read"])
  })
})

describe("resolveAdminScope — invalid scope is not the same as zero grants", () => {
  it("a valid scope with no grants is VALID", () => {
    expect(resolveAdminScope(subject({ permissions: [] }))).toMatchObject({ valid: true, invalidReason: null, scope: { tier: "COUNTRY", countryIds: ["ke"] } })
  })
  it("names why a scope is invalid, and falls back to nothing — never to another scope", () => {
    expect(resolveAdminScope(subject({ scopes: [] }))).toMatchObject({ valid: false, invalidReason: "MALFORMED_SCOPE", scope: { isGlobal: false, countryIds: [], marketplaceAreaIds: [], tier: "NONE" } })
    expect(resolveAdminScope(subject({ role: null }))).toMatchObject({ valid: false, invalidReason: "NO_ROLE", scope: { isGlobal: false, countryIds: [] } })
    expect(resolveAdminScope(subject({ role: { name: "identity_admin", permissions: [] }, scopes: NAIROBI })))
      .toMatchObject({ valid: false, invalidReason: "SCOPE_NOT_ALLOWED_FOR_ROLE", scope: { isGlobal: false, marketplaceAreaIds: [] } })
  })
  it("a MARKET scope is valid only while its area is authorized and not retired — re-checked every read", () => {
    for (const bad of [area({ authorizedAt: null }), area({ retiredAt: new Date("2026-12-10T00:00:00.000Z") })]) {
      const scopes = [{ ...NAIROBI_ROW, marketplaceArea: bad }]
      expect(resolveAdminScope(subject({ scopes })))
        .toMatchObject({ valid: false, invalidReason: "SCOPE_MARKET_INACTIVE", scope: { isGlobal: false, countryIds: [], marketplaceAreaIds: [] } })
      expect(effectivePermissionKeys(subject({ scopes }))).toEqual([])
    }
    // the same admin in an authorized, live area is a working admin
    expect(effectivePermissionKeys(subject({ scopes: NAIROBI }))).toEqual(["merchants:meals:read", "merchants:meals:moderate"])
  })
  it("a MARKET scope whose area was not loaded fails closed", () => {
    const unknown = [{ ...NAIROBI_ROW, marketplaceArea: undefined }]
    expect(resolveAdminScope(subject({ scopes: unknown })).valid).toBe(false)
  })
  it("a MARKET scope is never country-wide, and a tampered country fails closed", () => {
    expect(resolveAdminScope(subject({ scopes: NAIROBI })).scope)
      .toEqual({ isGlobal: false, countryIds: [], marketplaceAreaIds: ["nbo"], marketCountryId: "ke", tier: "MARKET" })
    const tampered = [{ ...NAIROBI_ROW, countryId: "ug" }]
    expect(resolveAdminScope(subject({ scopes: tampered }))).toMatchObject({ valid: false, invalidReason: "MALFORMED_SCOPE" })
  })
})

describe("rolePoolKeys", () => {
  it("is the active pool keys", () => {
    expect([...rolePoolKeys({ name: "x", permissions: [perm("a:b:c"), perm("d:e:f", false)] })]).toEqual(["a:b:c"])
    expect([...rolePoolKeys(null)]).toEqual([])
  })
})

describe("effectivelyHoldsWhere — the same rule for queries that SELECT admins", () => {
  const where = effectivelyHoldsWhere("merchants:meals:moderate")

  it("requires an active account, an active grant AND the key in the holder's current role pool", () => {
    expect(where.status).toBe("active")
    expect(where.permissions).toEqual({ some: { permission: { key: "merchants:meals:moderate", isActive: true } } })
    expect(where.role).toEqual({ permissions: { some: { permission: { key: "merchants:meals:moderate", isActive: true } } } })
  })

  it("requires a scope row of a tier the holder's role allows — one branch per role rule, nothing else", () => {
    expect(where.OR).toEqual(Object.entries(ROLE_SCOPE_RULES).map(([name, rule]) => ({
      role: { name },
      scopes: { some: {
        scopeType: { in: rule.allowedScopes },
        OR       : [{ marketplaceAreaId: null }, { marketplaceArea: { authorizedAt: { not: null }, retiredAt: null } }],
      } },
    })))
  })

  it("sets no top-level `scopes`, so a caller's own scope filter can sit beside it", () => {
    expect(Object.keys(where).sort()).toEqual(["OR", "permissions", "role", "status"])
  })
})
