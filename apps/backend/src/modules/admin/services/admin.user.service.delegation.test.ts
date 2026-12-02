import { describe, it, expect, beforeEach, afterAll, vi } from "vitest"
import express from "express"
import type { AddressInfo } from "node:net"
import { ROLE_POOLS } from "../../../../../../packages/database/src/seed/admin/data/role-permissions.data"
import { ALL_PERMISSION_KEYS } from "../../../../../../packages/database/src/seed/admin/data/permissions.data"

/*
 * RBAC Phase 1 / 1.1 — delegation and privilege-escalation boundaries, driven
 * through the REAL admin.user.service (and, at the end, the real router)
 * against an in-memory database seeded from the real role pools. Every
 * refusal is also checked to have written NOTHING: the whole store, audit
 * rows included, is compared before and after.
 *
 * The fake implements exactly the Prisma calls the service makes, and always
 * returns the joined shape (role + pool, grants, scope + city country), a
 * superset of every include the service asks for. `$transaction(fn)` rolls the
 * store back if fn throws, like the real one.
 */

type Row = Record<string, any>
interface Store {
  roles: Row[]; permissions: Row[]; rolePerms: Row[]; users: Row[]
  grants: Row[]; scopes: Row[]; countries: Row[]; cities: Row[]; audits: Row[]; setups: Row[]
}

const h = vi.hoisted(() => ({
  store : null as unknown as Store,
  seq   : 0,
  /** Forces every optimistic version check to lose, as a concurrent writer would. */
  loseVersionRace: false,
  /** Forces the version check on ONE row to lose. */
  loseVersionFor : null as string | null,
  /** Makes the in-transaction audit write fail. */
  failAudit      : false,
}))

function clone<T>(v: T): T { return structuredClone(v) }

function joinUser(u: Row): Row {
  const s = h.store
  const role = u.roleId ? s.roles.find((r) => r.id === u.roleId) : null
  const ref = (id: string | null | undefined) => {
    const r = id ? s.users.find((x) => x.id === id) : null
    return r ? { id: r.id, firstName: r.firstName, lastName: r.lastName, email: r.email } : null
  }
  return {
    ...clone(u),
    createdBy       : ref(u.createdById),
    invitationSentBy: ref(u.invitationSentById),
    permissionSetup : (() => {
      const t = s.setups.find((x) => x.adminUserId === u.id)
      return t ? { ...clone(t), resolvedBy: ref(t.resolvedById) } : null
    })(),
    role: role ? {
      ...clone(role),
      permissions: s.rolePerms.filter((rp) => rp.roleId === role.id)
        .map((rp) => ({ ...rp, permission: clone(s.permissions.find((p) => p.id === rp.permissionId)) })),
    } : null,
    permissions: s.grants.filter((g) => g.adminUserId === u.id)
      .map((g) => ({ ...clone(g), permission: clone(s.permissions.find((p) => p.id === g.permissionId)) })),
    scopes: s.scopes.filter((sc) => sc.adminUserId === u.id)
      .map((sc) => {
        const city = sc.cityId ? s.cities.find((c) => c.id === sc.cityId) : null
        return {
          ...clone(sc),
          city   : city ? { id: city.id, name: city.id, countryId: city.countryId, status: city.status } : null,
          country: sc.countryId ? { id: sc.countryId, name: sc.countryId, code: sc.countryId } : null,
        }
      }),
  }
}

/** A small evaluator for the Prisma where-clauses the service builds for admin reads. */
function matches(u: Row, where: any): boolean {
  if (!where) return true
  for (const [k, v] of Object.entries(where) as Array<[string, any]>) {
    if (k === "AND") { if (!(v as any[]).every((w) => matches(u, w))) return false; continue }
    if (k === "OR")  { if (!(v as any[]).some((w) => matches(u, w))) return false; continue }
    if (k === "scopes") {
      const rows = joinUser(u).scopes
      if (!rows.some((r: Row) => matchesRow(r, v.some))) return false
      continue
    }
    if (k === "permissions") {
      if (!joinUser(u).permissions.some((g: Row) => matchesRow(g.permission, v.some.permission))) return false
      continue
    }
    if (k === "role") {
      const role = joinUser(u).role
      if (!role) return false
      if (v.name !== undefined && !matchesValue(role.name, v.name)) return false
      if (v.permissions && !role.permissions.some((rp: Row) => matchesRow(rp.permission, v.permissions.some.permission))) return false
      continue
    }
    if (!matchesValue(u[k], v)) return false
  }
  return true
}
function matchesRow(r: Row, where: any): boolean {
  for (const [k, v] of Object.entries(where) as Array<[string, any]>) {
    if (k === "OR")  { if (!(v as any[]).some((w) => matchesRow(r, w))) return false; continue }
    if (k === "city") { if (!r.city || !matchesRow(r.city, v)) return false; continue }
    if (!matchesValue(r[k], v)) return false
  }
  return true
}
function matchesValue(actual: any, cond: any): boolean {
  if (cond && typeof cond === "object" && !(cond instanceof Date)) {
    if ("not" in cond && actual === cond.not) return false
    if ("in" in cond && !cond.in.includes(actual)) return false
    if ("contains" in cond && !String(actual ?? "").toLowerCase().includes(String(cond.contains).toLowerCase())) return false
    return true
  }
  return actual === cond
}

function makeDb(): any {
  const db: any = {
    adminUser: {
      findUnique: async ({ where }: any) => {
        const u = h.store.users.find((x) => (where.id ? x.id === where.id : x.email === where.email))
        return u ? joinUser(u) : null
      },
      findFirst: async ({ where }: any) => h.store.users.find((x) => x.employeeId === where.employeeId) ?? null,
      findMany : async ({ where, skip, take }: any) => {
        const rows = h.store.users.filter((u) => matches(u, where)).map(joinUser)
        return rows.slice(skip ?? 0, take ? (skip ?? 0) + take : undefined)
      },
      count    : async ({ where }: any) => h.store.users.filter((u) => matches(u, where)).length,
      groupBy  : async ({ where }: any) => {
        const counts = new Map<string, number>()
        for (const u of h.store.users.filter((x) => matches(x, where))) counts.set(u.status, (counts.get(u.status) ?? 0) + 1)
        return [...counts].map(([status, n]) => ({ status, _count: { _all: n } }))
      },
      create: async ({ data }: any) => {
        const row = { id: `new-${++h.seq}`, externalAuthId: null, invitationSentCount: 0, updatedAt: new Date(), ...data }
        h.store.users.push(row)
        return clone(row)
      },
      update: async ({ where, data }: any) => {
        const u = h.store.users.find((x) => x.id === where.id)!
        for (const [k, v] of Object.entries(data)) {
          u[k] = v && typeof v === "object" && "increment" in (v as Row) ? (u[k] ?? 0) + (v as Row).increment : v
        }
        u.updatedAt = new Date(u.updatedAt.getTime() + 1)
        return clone(u)
      },
      updateMany: async ({ where, data }: any) => {
        if (where.updatedAt) {
          const u = h.store.users.find((x) => x.id === where.id && x.updatedAt.getTime() === where.updatedAt.getTime())
          if (!u || h.loseVersionRace || h.loseVersionFor === where.id) return { count: 0 }
          u.updatedAt = new Date(Math.max(data.updatedAt.getTime(), u.updatedAt.getTime() + 1))
          return { count: 1 }
        }
        // A status-conditional transition.
        const u = h.store.users.find((x) => x.id === where.id && matchesValue(x.status, where.status))
        if (!u) return { count: 0 }
        for (const [k, v] of Object.entries(data)) {
          u[k] = v && typeof v === "object" && "increment" in (v as Row) ? (u[k] ?? 0) + (v as Row).increment : v
        }
        u.updatedAt = new Date(u.updatedAt.getTime() + 1)
        return { count: 1 }
      },
    },
    adminRole: {
      findUnique: async ({ where }: any) => clone(h.store.roles.find((r) => r.id === where.id) ?? null),
    },
    adminPermission: {
      findMany: async ({ where }: any) => clone(h.store.permissions.filter((p) => where.key.in.includes(p.key))),
    },
    adminUserPermission: {
      deleteMany: async ({ where }: any) => {
        h.store.grants = h.store.grants.filter((g) => g.adminUserId !== where.adminUserId)
        return { count: 0 }
      },
      createMany: async ({ data }: any) => {
        for (const d of data) h.store.grants.push({ id: `g-${++h.seq}`, ...d })
        return { count: data.length }
      },
      findMany: async ({ where }: any) => h.store.grants.filter((g) => g.adminUserId === where.adminUserId)
        .map((g) => ({ permission: { key: h.store.permissions.find((p) => p.id === g.permissionId)!.key } })),
      count: async ({ where }: any) => h.store.grants.filter((g) => g.adminUserId === where.adminUserId).length,
    },
    adminPermissionSetup: {
      findUnique: async ({ where }: any) => clone(h.store.setups.find((t) => t.adminUserId === where.adminUserId) ?? null),
      findMany  : async ({ where, take }: any) => h.store.setups
        .filter((t) => t.status === where.status)
        .map((t): Row => ({ ...clone(t), adminUser: h.store.users.find((u) => u.id === t.adminUserId)! }))
        .filter((t) => matches(t.adminUser, where.adminUser))
        .sort((a, b) => a.openedAt.getTime() - b.openedAt.getTime())
        .slice(0, take)
        .map((t) => ({ ...t, adminUser: joinUser(t.adminUser) })),
      createMany: async ({ data, skipDuplicates }: any) => {
        let count = 0
        for (const d of data) {
          if (h.store.setups.some((t) => t.adminUserId === d.adminUserId)) {
            if (skipDuplicates) continue
            throw Object.assign(new Error("unique"), { code: "P2002" })
          }
          h.store.setups.push({ status: "PENDING", openedAt: new Date(t0++), resolvedAt: null, resolvedById: null, ...d })
          count++
        }
        return { count }
      },
      updateMany: async ({ where, data }: any) => {
        const rows = h.store.setups.filter((t) => t.adminUserId === where.adminUserId && t.status === where.status)
        for (const t of rows) Object.assign(t, data)
        return { count: rows.length }
      },
      deleteMany: async ({ where }: any) => {
        const before = h.store.setups.length
        h.store.setups = h.store.setups.filter((t) => t.adminUserId !== where.adminUserId)
        return { count: before - h.store.setups.length }
      },
    },
    adminUserScope: {
      deleteMany: async ({ where }: any) => {
        h.store.scopes = h.store.scopes.filter((sc) => sc.adminUserId !== where.adminUserId)
        return { count: 0 }
      },
      create: async ({ data }: any) => {
        const row = { id: `s-${++h.seq}`, ...data }
        h.store.scopes.push(row)
        return clone(row)
      },
    },
    auditLog: {
      create: async ({ data }: any) => {
        if (h.failAudit) throw new Error("audit write failed")
        h.store.audits.push(clone(data))
        return data
      },
    },
    country: { findUnique: async ({ where }: any) => clone(h.store.countries.find((c) => c.id === where.id) ?? null) },
    city   : { findUnique: async ({ where }: any) => clone(h.store.cities.find((c) => c.id === where.id) ?? null) },
    $transaction: async (arg: any) => {
      if (Array.isArray(arg)) return Promise.all(arg)
      const snapshot = clone(h.store)
      try { return await arg(db) } catch (err) { h.store = snapshot; throw err }
    },
  }
  return db
}

vi.mock("@repo/db", () => ({
  prisma          : makeDb(),
  Prisma          : {},
  AdminPermissionSetupStatus: { PENDING: "PENDING", COMPLETED: "COMPLETED", CANCELLED: "CANCELLED" },
  AdminUserStatus : { pending: "pending", invited: "invited", active: "active", suspended: "suspended", deactivated: "deactivated" },
  GeoStatus       : { ACTIVE: "ACTIVE", INACTIVE: "INACTIVE" },
  AdminReviewAvailability: { AVAILABLE: "AVAILABLE", UNAVAILABLE: "UNAVAILABLE" },
  AdminScopeType  : { GLOBAL: "GLOBAL", COUNTRY: "COUNTRY", CITY: "CITY" },
  MerchantApplicationStatus: {},
  SYSTEM_USER_ID  : "system",
}))
vi.mock("@/env", () => ({ env: { CLERK_ADMIN_INVITE_REDIRECT_URL: "https://erp.example.test/sign-up" } }))
vi.mock("@/lib/clerk", () => ({
  ClerkAdminStateService: { createInvitation: vi.fn(), banUser: vi.fn(), unbanUser: vi.fn(), deleteUser: vi.fn() },
}))
vi.mock("@/services/audit", () => ({ auditService: { log: vi.fn(), security: vi.fn() } }))
vi.mock("@/lib/pino/logger", () => {
  const silent: any = { info: () => {}, warn: () => {}, error: () => {}, debug: () => {} }
  silent.child = () => silent
  return { logger: silent }
})
vi.mock("./admin.reviewerAvailability.service", () => ({ applyAvailabilityChange: vi.fn(async () => ({ success: true })) }))
// The router imports the middleware barrel, whose token verifier needs real
// Clerk config. Only requirePermission is used by the router — the real one.
vi.mock("@/modules/admin/middleware", async () => ({
  requirePermission   : (await import("@/modules/admin/middleware/requirePermission")).requirePermission,
  requireAnyPermission: (await import("@/modules/admin/middleware/requirePermission")).requireAnyPermission,
}))

const svc = await import("./admin.user.service")
const setupSvc = await import("./admin.permissionSetup.service")
const { ClerkAdminStateService } = await import("@/lib/clerk")
const { handleUpdateRole, handleUpdateScopes, handleUpdatePermissions } = await import("../controllers/admin.user.controller")
const { default: userRouter } = await import("../routes/v1/admin.user.routes")

// ─── Fixtures ────────────────────────────────────────────────────────────────

const ROLE_NAMES = ["super_admin", "identity_admin", "operations_admin", "finance", "merchant_ops", "customer_care", "courier_ops", "system"]
const roleId = (name: string) => `role-${name}`
const permId = (key: string) => `perm-${key}`
const MANAGE  = "admin_users:permissions:manage"
const RECOVER = "admin_users:permissions:recover"
const ID_POOL = ROLE_POOLS.identity_admin!
const VO_POOL = ROLE_POOLS.merchant_ops!
/** A merchant_ops lead's keys: the whole pool, management included. */
const VO_LEAD = VO_POOL
/** An ordinary merchant_ops admin's keys: the pool without the management key. */
const VO_PLAIN = VO_POOL.filter((k) => k !== MANAGE)

const SCOPE = {
  GLOBAL: { scopeType: "GLOBAL", countryId: null, cityId: null },
  KE    : { scopeType: "COUNTRY", countryId: "ke", cityId: null },
  UG    : { scopeType: "COUNTRY", countryId: "ug", cityId: null },
  NBO   : { scopeType: "CITY", countryId: "ke", cityId: "nbo" },
  MSA   : { scopeType: "CITY", countryId: "ke", cityId: "msa" },
  KLA   : { scopeType: "CITY", countryId: "ug", cityId: "kla" },
} as const

function seed(): void {
  h.seq = 0
  h.loseVersionRace = false
  h.loseVersionFor  = null
  h.failAudit       = false
  const s: Store = { roles: [], permissions: [], rolePerms: [], users: [], grants: [], scopes: [], countries: [], cities: [], audits: [], setups: [] }
  for (const name of ROLE_NAMES) s.roles.push({ id: roleId(name), name, displayName: name })
  for (const key of ALL_PERMISSION_KEYS) s.permissions.push({ id: permId(key), key, isActive: true, module: key.split(":")[0], description: "" })
  for (const [role, keys] of Object.entries(ROLE_POOLS)) {
    for (const key of keys) s.rolePerms.push({ roleId: roleId(role), permissionId: permId(key) })
  }
  s.countries.push({ id: "ke" }, { id: "ug" })
  s.cities.push(
    { id: "nbo", countryId: "ke", status: "ACTIVE" },
    { id: "msa", countryId: "ke", status: "ACTIVE" },
    { id: "ksm", countryId: "ke", status: "INACTIVE" },
    { id: "kla", countryId: "ug", status: "ACTIVE" },
  )
  h.store = s
}

let t0 = 1_700_000_000_000
function addAdmin(id: string, role: string | null, scope: Row | null, keys: readonly string[] = [], status = "active"): string {
  h.store.users.push({
    id, email: `${id.toLowerCase()}@example.test`, firstName: id, lastName: "Test", middleName: null, employeeId: null,
    roleId: role ? roleId(role) : null, status, externalAuthId: null, invitationSentCount: 0, updatedAt: new Date(t0++),
  })
  if (scope) h.store.scopes.push({ id: `s-${id}`, adminUserId: id, ...scope })
  for (const key of keys) h.store.grants.push({ id: `g-${id}-${key}`, adminUserId: id, permissionId: permId(key), grantedById: "seed" })
  return id
}
const grantsOf = (id: string) => h.store.grants.filter((g) => g.adminUserId === id)
  .map((g) => h.store.permissions.find((p) => p.id === g.permissionId)!.key).sort()
const scopeOf  = (id: string) => h.store.scopes.filter((s) => s.adminUserId === id)
  .map(({ scopeType, countryId, cityId }) => ({ scopeType, countryId, cityId }))
const userOf   = (id: string) => h.store.users.find((u) => u.id === id)!
const lastAudit = () => h.store.audits.at(-1)!
const revoke = (id: string, key: string) => {
  h.store.grants = h.store.grants.filter((g) => !(g.adminUserId === id && g.permissionId === permId(key)))
}

function setUpStaff(): void {
  addAdmin("super",   "super_admin",    SCOPE.GLOBAL, ALL_PERMISSION_KEYS)
  addAdmin("super2",  "super_admin",    SCOPE.GLOBAL, ALL_PERMISSION_KEYS)
  addAdmin("idG",     "identity_admin", SCOPE.GLOBAL, ID_POOL)
  addAdmin("idKE",    "identity_admin", SCOPE.KE, ID_POOL)
  addAdmin("idKE2",   "identity_admin", SCOPE.KE, ID_POOL)
  addAdmin("idKE3",   "identity_admin", SCOPE.KE)
  addAdmin("idUG",    "identity_admin", SCOPE.UG, ID_POOL)
  // Legacy, now-invalid: an identity admin at CITY scope.
  addAdmin("idNBO",   "identity_admin", SCOPE.NBO, ID_POOL)
  addAdmin("voG",     "merchant_ops",     SCOPE.GLOBAL, VO_LEAD)
  addAdmin("voG2",    "merchant_ops",     SCOPE.GLOBAL, VO_LEAD)
  addAdmin("voG3",    "merchant_ops",     SCOPE.GLOBAL)
  addAdmin("voLeadKE","merchant_ops",     SCOPE.KE, VO_LEAD)
  addAdmin("voLeadKE2","merchant_ops",    SCOPE.KE, VO_LEAD)
  addAdmin("voKE",    "merchant_ops",     SCOPE.KE)
  addAdmin("voPlainKE","merchant_ops",    SCOPE.KE, VO_PLAIN)
  addAdmin("voNBO",   "merchant_ops",     SCOPE.NBO)
  addAdmin("voLeadNBO","merchant_ops",    SCOPE.NBO, VO_LEAD)
  addAdmin("voUG",    "merchant_ops",     SCOPE.UG)
  addAdmin("voKLA",   "merchant_ops",     SCOPE.KLA)
  addAdmin("finKE",   "finance",        SCOPE.KE)
  addAdmin("ccKE",    "customer_care",  SCOPE.KE, ROLE_POOLS.customer_care!)
}

/** Refused with `code`, and the store is byte-for-byte unchanged. */
async function refusedWithoutWrites(promise: () => Promise<unknown>, code: string): Promise<void> {
  const before = JSON.stringify(h.store)
  let got = "NO_ERROR"
  try { await promise() } catch (e) { got = (e as { code?: string }).code ?? String(e) }
  expect(got).toBe(code)
  expect(JSON.stringify(h.store)).toBe(before)
}

const create = (actorId: string, roleName: string, scopes?: unknown, extra: Row = {}) =>
  svc.createAdminUser({
    firstName: "New", lastName: "Hire", email: `hire-${++h.seq}@example.test`, roleId: roleId(roleName),
    scopes: scopes as never, ...extra,
  }, actorId)

const grant = (targetId: string, keys: unknown, actorId: string) =>
  svc.updateAdminUserPermissions({ adminUserId: targetId, permissionKeys: keys as string[] }, actorId)

const recover = (targetId: string, keys: unknown, actorId: string) =>
  svc.updateAdminUserPermissions({ adminUserId: targetId, permissionKeys: keys as string[] }, actorId, "recovery")

const rescope = (targetId: string, scope: Row, actorId: string) =>
  svc.updateAdminUserScopes({ adminUserId: targetId, scopes: [scope] as never }, actorId)

beforeEach(() => {
  seed()
  setUpStaff()
})

// ─── The catalogue the policy relies on ──────────────────────────────────────

describe("role pools", () => {
  it("no role's pool covers another role's pool except super_admin's — cross-role authority stays super-only", () => {
    const roles = Object.keys(ROLE_POOLS)
    for (const actor of roles) {
      for (const target of roles) {
        if (actor === target) continue
        const covers = ROLE_POOLS[target]!.every((k) => ROLE_POOLS[actor]!.includes(k))
        expect({ actor, target, covers }).toEqual({ actor, target, covers: actor === "super_admin" })
      }
    }
  })

  it("the management key is a ceiling entry only where superiors are designated", () => {
    const holders = Object.entries(ROLE_POOLS).filter(([, keys]) => keys.includes(MANAGE)).map(([role]) => role).sort()
    expect(holders).toEqual(["finance", "identity_admin", "merchant_ops", "super_admin"])
  })
})

// ─── 1–5. Identity provisioning ──────────────────────────────────────────────

describe("identity provisioning", () => {
  it("1. a GLOBAL identity admin provisions GLOBAL, COUNTRY and CITY admins of any role, anywhere, with no permissions", async () => {
    const cases: Array<[string, Row]> = [
      ["finance", { scopeType: "GLOBAL" }],
      ["operations_admin", { scopeType: "COUNTRY", countryId: "ug" }],
      ["merchant_ops", { scopeType: "COUNTRY", countryId: "ke" }],
      ["customer_care", { scopeType: "CITY", cityId: "kla" }],
      ["courier_ops", { scopeType: "CITY", cityId: "nbo" }],
      ["identity_admin", { scopeType: "COUNTRY", countryId: "ug" }],
      ["identity_admin", { scopeType: "GLOBAL" }],
    ]
    for (const [role, scope] of cases) {
      const user = await create("idG", role, [scope])
      expect(userOf(user.id).roleId).toBe(roleId(role))
      expect(userOf(user.id).status).toBe("pending")
      expect(scopeOf(user.id)).toHaveLength(1)
      expect(scopeOf(user.id)[0]!.scopeType).toBe(scope.scopeType)
      expect(grantsOf(user.id)).toEqual([])
    }
  })

  it("…a CITY scope's country is the city's own, and the audit row (written in the same transaction) records the real role, scope and empty grants", async () => {
    const user = await create("idG", "merchant_ops", [{ scopeType: "CITY", cityId: "kla" }])
    expect(scopeOf(user.id)).toEqual([{ scopeType: "CITY", countryId: "ug", cityId: "kla" }])
    expect(lastAudit().action).toBe("admin_user.created")
    expect(lastAudit().changes.after).toMatchObject({
      roleName: "merchant_ops", scope: { scopeType: "CITY", countryId: "ug", cityId: "kla" }, permissions: [],
    })
  })

  it("2. a COUNTRY identity admin provisions COUNTRY admins in its country and CITY admins in its active cities", async () => {
    const a = await create("idKE", "finance", [{ scopeType: "COUNTRY", countryId: "ke" }])
    const b = await create("idKE", "customer_care", [{ scopeType: "CITY", cityId: "msa" }])
    const c = await create("idKE", "identity_admin", [{ scopeType: "COUNTRY", countryId: "ke" }])
    expect(scopeOf(a.id)).toEqual([SCOPE.KE])
    expect(scopeOf(b.id)).toEqual([{ scopeType: "CITY", countryId: "ke", cityId: "msa" }])
    expect(scopeOf(c.id)).toEqual([SCOPE.KE])
  })

  it("…the scope is always explicit: an absent or empty one is refused, never inherited from the creator", async () => {
    await refusedWithoutWrites(() => create("idKE", "merchant_ops", undefined), "SCOPE_REQUIRED")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", []), "SCOPE_REQUIRED")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", null), "SCOPE_REQUIRED")
  })

  it("…a COUNTRY identity admin creates a peer COUNTRY identity admin in its own country (no same-role hierarchy)", async () => {
    const peer = await create("idKE", "identity_admin", [SCOPE.KE])
    expect(scopeOf(peer.id)).toEqual([SCOPE.KE])
    expect(grantsOf(peer.id)).toEqual([])
  })

  it("3. a COUNTRY identity admin cannot provision GLOBAL or another country's admins", async () => {
    await refusedWithoutWrites(() => create("idKE", "merchant_ops", [{ scopeType: "GLOBAL" }]), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => create("idKE", "merchant_ops", [{ scopeType: "COUNTRY", countryId: "ug" }]), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => create("idKE", "merchant_ops", [{ scopeType: "CITY", cityId: "kla" }]), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => create("idKE", "identity_admin", [{ scopeType: "GLOBAL" }]), "SCOPE_FORBIDDEN")
  })

  // Phase 2: an identity admin left at CITY scope holds a scope its role does not allow, so it has NO
  // effective permissions at all — refused before any scope rule is reached.
  it("4. a CITY-scoped identity administrator (an invalid assignment) cannot provision, re-role, re-scope or suspend", async () => {
    await refusedWithoutWrites(() => create("idNBO", "merchant_ops", [{ scopeType: "CITY", cityId: "nbo" }]), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voNBO", roleId: roleId("finance") }, "idNBO"), "FORBIDDEN")
    await refusedWithoutWrites(() => rescope("voNBO", { scopeType: "CITY", cityId: "msa" }, "idNBO"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.suspendAdminUser("voNBO", "reason", "idNBO"), "FORBIDDEN")
  })

  it("…a non-identity role cannot provision at all (no capability in its pool)", async () => {
    await refusedWithoutWrites(() => create("voG", "merchant_ops", [{ scopeType: "COUNTRY", countryId: "ke" }]), "FORBIDDEN")
  })

  it("5. role/scope pairs follow the provisioning policy, not the old per-role tiers", async () => {
    await expect(create("idG", "operations_admin", [{ scopeType: "CITY", cityId: "nbo" }])).resolves.toBeTruthy()
    await expect(create("idG", "customer_care", [{ scopeType: "GLOBAL" }])).resolves.toBeTruthy()
    await expect(create("idKE", "finance", [{ scopeType: "CITY", cityId: "nbo" }])).resolves.toBeTruthy()
    await refusedWithoutWrites(() => create("idG", "identity_admin", [{ scopeType: "CITY", cityId: "nbo" }]), "INVALID_SCOPE_FOR_ROLE")
    await refusedWithoutWrites(() => create("idG", "super_admin", [{ scopeType: "GLOBAL" }]), "INVALID_ROLE")
    await refusedWithoutWrites(() => create("idG", "system", [{ scopeType: "GLOBAL" }]), "INVALID_ROLE")
  })
})

// ─── 6. No operational grants from identity admins ───────────────────────────

describe("identity administrators grant no operational permissions", () => {
  it("6a. creation carrying permissions is refused outright — for every actor", async () => {
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [SCOPE.KE], { permissionKeys: ["merchants:outlets:read"] }), "PERMISSIONS_NOT_GRANTABLE_AT_PROVISIONING")
    await refusedWithoutWrites(() => create("super", "merchant_ops", [SCOPE.KE], { permissionKeys: ["merchants:outlets:read"] }), "PERMISSIONS_NOT_GRANTABLE_AT_PROVISIONING")
    await refusedWithoutWrites(() => create("idG", "identity_admin", [SCOPE.KE], { permissionKeys: [MANAGE] }), "PERMISSIONS_NOT_GRANTABLE_AT_PROVISIONING")
  })

  it("6b. a later permission update by an identity admin on an operational role is refused", async () => {
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "idG"), "ROLE_NOT_MANAGEABLE")
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "idKE"), "ROLE_NOT_MANAGEABLE")
  })

  it("6c. a stale out-of-pool grant on the identity admin is not authority either", async () => {
    h.store.grants.push({ id: "stale", adminUserId: "idG", permissionId: permId("merchants:outlets:read"), grantedById: "seed" })
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "idG"), "ROLE_NOT_MANAGEABLE")
  })
})

// ─── 7–10. Designated superiors ──────────────────────────────────────────────

describe("designated superior administrators", () => {
  it("7a. super_admin grants pool keys it holds — through pool coverage, with the audit row in the same transaction", async () => {
    await grant("voKE", ["merchants:outlets:read", "merchants:accounts:ban"], "super")
    expect(grantsOf("voKE")).toEqual(["merchants:accounts:ban", "merchants:outlets:read"])
    expect(lastAudit().action).toBe("admin_user.permissions_updated")
    expect(lastAudit().changes.before).toEqual({ permissions: [] })
    expect([...lastAudit().changes.after.permissions].sort()).toEqual(["merchants:accounts:ban", "merchants:outlets:read"])
  })

  it("7b. …never outside the target role's pool", async () => {
    await refusedWithoutWrites(() => grant("voKE", ["customers:accounts:suspend"], "super"), "PERMISSIONS_OUT_OF_POOL")
  })

  it("7c. authority over another role comes from POOLS, not the role name", async () => {
    // A super_admin whose role pool no longer covers merchant_ops manages no merchant_ops admin.
    h.store.rolePerms = h.store.rolePerms.filter((rp) => !(rp.roleId === roleId("super_admin") && rp.permissionId === permId("merchants:outlets:inspect")))
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "super"), "ROLE_NOT_MANAGEABLE")
  })

  it("7d. a merchant_ops lead grants keys it holds; a key it does not hold is refused", async () => {
    await grant("voNBO", ["merchants:outlets:read"], "voLeadKE")
    expect(grantsOf("voNBO")).toEqual(["merchants:outlets:read"])
    revoke("voLeadKE", "merchants:accounts:ban")
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read", "merchants:accounts:ban"], "voLeadKE"), "PERMISSION_NOT_HELD")
  })

  it("7e. missing management capability — including a stale grant of it outside the role pool", async () => {
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voPlainKE"), "FORBIDDEN")
    // customer_care has no management key in its pool: a grant row of it is not authority.
    h.store.grants.push({ id: "cc-stale", adminUserId: "ccKE", permissionId: permId(MANAGE), grantedById: "seed" })
    addAdmin("ccNBO", "customer_care", SCOPE.NBO)
    await refusedWithoutWrites(() => grant("ccNBO", ["customers:profiles:read"], "ccKE"), "FORBIDDEN")
  })

  it("7f. an identity superior delegates identity keys it holds", async () => {
    await grant("idKE3", ["admin_users:profiles:read"], "idG")
    expect(grantsOf("idKE3")).toEqual(["admin_users:profiles:read"])
    revoke("idG", "audit_logs:all:read")
    await refusedWithoutWrites(() => grant("idKE3", ["audit_logs:all:read"], "idG"), "PERMISSION_NOT_HELD")
  })

  it("8. SAME-SCOPE management: a COUNTRY superior manages COUNTRY and CITY admins of its role in its own country", async () => {
    await grant("voKE", ["merchants:outlets:read"], "voLeadKE")
    await grant("voPlainKE", ["merchants:outlets:read"], "voLeadKE")
    await grant("voNBO", ["merchants:outlets:moderate"], "voLeadKE")
    expect(grantsOf("voKE")).toEqual(["merchants:outlets:read"])
    expect(grantsOf("voPlainKE")).toEqual(["merchants:outlets:read"])
    expect(grantsOf("voNBO")).toEqual(["merchants:outlets:moderate"])
    // Same for identity: a COUNTRY identity superior and a same-country identity admin who is not a superior.
    await grant("idKE3", ["admin_users:profiles:read"], "idKE")
    expect(grantsOf("idKE3")).toEqual(["admin_users:profiles:read"])
  })

  describe("same-level colleagues: permission OWNERSHIP decides, not rank", () => {
    const withoutBan = VO_LEAD.filter((k) => k !== "merchants:accounts:ban")

    it("a lead removes and re-adds a shared permission on a fellow lead; both versions move, audit in the transaction", async () => {
      const versions = () => [userOf("voLeadKE").updatedAt.getTime(), userOf("voLeadKE2").updatedAt.getTime()]
      const before = versions()
      await grant("voLeadKE2", withoutBan, "voLeadKE")
      expect(grantsOf("voLeadKE2")).not.toContain("merchants:accounts:ban")
      expect(grantsOf("voLeadKE2")).toContain(MANAGE)
      expect(lastAudit().metadata).toEqual({ added: [], removed: ["merchants:accounts:ban"], mode: "delegation" })
      await grant("voLeadKE2", VO_LEAD, "voLeadKE")
      expect(grantsOf("voLeadKE2")).toContain("merchants:accounts:ban")
      const after = versions()
      expect(after[0]).toBeGreaterThan(before[0]!)
      expect(after[1]).toBeGreaterThan(before[1]!)
    })

    it("a same-tier colleague grants and removes the management key it holds — no peer rule refuses it", async () => {
      await grant("voKE", [MANAGE], "voLeadKE")
      expect(grantsOf("voKE")).toEqual([MANAGE])
      await grant("voLeadKE2", VO_PLAIN, "voLeadKE")
      expect(grantsOf("voLeadKE2")).not.toContain(MANAGE)
      await grant("idKE3", [MANAGE], "idKE")
      expect(grantsOf("idKE3")).toEqual([MANAGE])
      await grant("voG3", [MANAGE], "voG")
      expect(grantsOf("voG3")).toEqual([MANAGE])
    })

    it("nobody adds OR removes a permission they do not hold themselves", async () => {
      revoke("voLeadKE", "merchants:accounts:ban")
      await refusedWithoutWrites(() => grant("voLeadKE2", withoutBan, "voLeadKE"), "PERMISSION_NOT_HELD")
      await refusedWithoutWrites(() => grant("voKE", ["merchants:accounts:ban"], "voLeadKE"), "PERMISSION_NOT_HELD")
      // below the actor too: ownership, not rank
      addAdmin("banNBO", "merchant_ops", SCOPE.NBO, ["merchants:accounts:ban"])
      await refusedWithoutWrites(() => grant("banNBO", [], "voLeadKE"), "PERMISSION_NOT_HELD")
    })

    it("a grant that fails inside its transaction leaves grants, versions and audit rows untouched", async () => {
      h.failAudit = true
      const before = JSON.stringify(h.store)
      await expect(grant("voLeadKE2", withoutBan, "voLeadKE")).rejects.toThrow("audit write failed")
      expect(JSON.stringify(h.store)).toBe(before)
    })
  })

  it("9. a COUNTRY lead cannot reach a GLOBAL admin, another country, or another role", async () => {
    await refusedWithoutWrites(() => grant("voG3", ["merchants:outlets:read"], "voLeadKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => grant("voUG", ["merchants:outlets:read"], "voLeadKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => grant("voKLA", ["merchants:outlets:read"], "voLeadKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => grant("finKE", [], "voLeadKE"), "ROLE_NOT_MANAGEABLE")
    await refusedWithoutWrites(() => grant("idG", [], "idKE"), "SCOPE_FORBIDDEN")
  })

  it("…super_admin still manages every department through pool coverage", async () => {
    await grant("voG2", VO_PLAIN, "super")
    expect(grantsOf("voG2")).not.toContain(MANAGE)
    await grant("voG2", VO_LEAD, "super")
    expect(grantsOf("voG2")).toContain(MANAGE)
  })

  it("…and a CITY admin never assigns permissions, even holding the key", async () => {
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadNBO"), "GRANTOR_SCOPE_REQUIRED")
  })

  it("10. a GLOBAL superior manages GLOBAL, COUNTRY and CITY admins of its role — including a COUNTRY superior", async () => {
    await grant("voG3", ["merchants:outlets:read"], "voG")
    await grant("voLeadKE", [...VO_PLAIN.filter((k) => k !== "merchants:outlets:inspect"), MANAGE], "voG")
    await grant("voKLA", ["merchants:outlets:read"], "voG")
    expect(grantsOf("voG3")).toEqual(["merchants:outlets:read"])
    expect(grantsOf("voLeadKE")).not.toContain("merchants:outlets:inspect")
    expect(grantsOf("voKLA")).toEqual(["merchants:outlets:read"])
  })

  it("…grants are refused to a deactivated administrator", async () => {
    userOf("voKE").status = "deactivated"
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "voLeadKE"), "INVALID_STATUS")
  })
})

// ─── 11. No self-elevation ───────────────────────────────────────────────────

describe("self-elevation", () => {
  it("11. no one grants themselves permissions, changes their own role or re-scopes themselves", async () => {
    await refusedWithoutWrites(() => grant("super", [], "super"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => grant("voLeadKE", VO_LEAD, "voLeadKE"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "idKE", roleId: roleId("finance") }, "idKE"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => rescope("idKE", { scopeType: "GLOBAL" }, "idKE"), "SELF_ACTION_FORBIDDEN")
  })

  it("…nor through a second account they provision: it starts with nothing, and they cannot grant to it", async () => {
    const puppet = await create("idKE", "merchant_ops", [SCOPE.KE])
    expect(grantsOf(puppet.id)).toEqual([])
    await refusedWithoutWrites(() => grant(puppet.id, ["merchants:accounts:commission_manage"], "idKE"), "ROLE_NOT_MANAGEABLE")
  })
})

// ─── 12. Role changes cannot carry or smuggle grants ─────────────────────────

describe("role changes", () => {
  it("12a. a role change clears every grant, and the old role's keys cannot be put back", async () => {
    await grant("voKE", ["merchants:outlets:read"], "super")
    await svc.updateAdminUserRole({ adminUserId: "voKE", roleId: roleId("finance") }, "idG")
    expect(userOf("voKE").roleId).toBe(roleId("finance"))
    expect(grantsOf("voKE")).toEqual([])
    expect(lastAudit()).toMatchObject({ action: "admin_user.role_updated", changes: { before: { permissions: ["merchants:outlets:read"] }, after: { permissions: [] } } })
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "super"), "PERMISSIONS_OUT_OF_POOL")
    await refusedWithoutWrites(() => grant("voKE", ["finance:reports:read"], "idG"), "ROLE_NOT_MANAGEABLE")
  })

  it("12b. one request cannot assign a role and permissions (or a scope) together", async () => {
    const run = async (handler: any, body: Row) => {
      const next = vi.fn()
      await handler({ params: { id: "voKE" }, body, adminUser: { id: "idG" } }, {}, next)
      return next.mock.calls[0]?.[0]?.code
    }
    const before = JSON.stringify(h.store)
    expect(await run(handleUpdateRole, { roleId: roleId("finance"), permissionKeys: ["finance:reports:read"] })).toBe("UNSUPPORTED_FIELD")
    expect(await run(handleUpdateRole, { roleId: roleId("finance"), scopes: [{ scopeType: "GLOBAL" }] })).toBe("UNSUPPORTED_FIELD")
    expect(await run(handleUpdateScopes, { scopes: [SCOPE.KE], roleId: roleId("finance") })).toBe("UNSUPPORTED_FIELD")
    expect(await run(handleUpdateScopes, { scopes: [SCOPE.NBO], permissionKeys: ["merchants:outlets:read"] })).toBe("UNSUPPORTED_FIELD")
    expect(await run(handleUpdatePermissions, { permissionKeys: [], roleId: roleId("finance") })).toBe("UNSUPPORTED_FIELD")
    expect(await run(handleUpdatePermissions, { permissionKeys: [], scopes: [SCOPE.NBO] })).toBe("UNSUPPORTED_FIELD")
    expect(JSON.stringify(h.store)).toBe(before)
  })

  it("…a role the target's scope cannot hold is refused until the scope changes", async () => {
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voNBO", roleId: roleId("identity_admin") }, "idG"), "SCOPE_ROLE_MISMATCH")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voKE", roleId: roleId("super_admin") }, "idG"), "INVALID_ROLE")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voKE", roleId: roleId("merchant_ops") }, "idG"), "NO_CHANGE")
  })
})

// ─── Scope changes reset every grant ─────────────────────────────────────────

describe("scope changes reset individual grants", () => {
  const TRANSITIONS: Array<[string, Row, Row]> = [
    ["CITY → another CITY",   SCOPE.NBO,    { scopeType: "CITY", cityId: "msa" }],
    ["CITY → COUNTRY",        SCOPE.NBO,    { scopeType: "COUNTRY", countryId: "ke" }],
    ["COUNTRY → other COUNTRY", SCOPE.KE,   { scopeType: "COUNTRY", countryId: "ug" }],
    ["COUNTRY → CITY",        SCOPE.KE,     { scopeType: "CITY", cityId: "nbo" }],
    ["COUNTRY → GLOBAL",      SCOPE.KE,     { scopeType: "GLOBAL" }],
    ["GLOBAL → COUNTRY",      SCOPE.GLOBAL, { scopeType: "COUNTRY", countryId: "ke" }],
    ["GLOBAL → CITY",         SCOPE.GLOBAL, { scopeType: "CITY", cityId: "kla" }],
    ["CITY → GLOBAL",         SCOPE.NBO,    { scopeType: "GLOBAL" }],
    ["CITY → other country's CITY", SCOPE.NBO, { scopeType: "CITY", cityId: "kla" }],
  ]

  for (const [label, from, to] of TRANSITIONS) {
    it(`${label}: role kept, scope replaced, every grant cleared, all recorded in one audit row`, async () => {
      addAdmin("mover", "merchant_ops", from, ["merchants:outlets:read", "merchants:accounts:ban"])
      const result = await rescope("mover", to, "idG")
      expect(result.permissionsCleaned).toBe(2)
      expect(userOf("mover").roleId).toBe(roleId("merchant_ops"))
      expect(userOf("mover").email).toBe("mover@example.test")
      expect(scopeOf("mover")).toHaveLength(1)
      expect(scopeOf("mover")[0]!.scopeType).toBe(to.scopeType)
      expect(grantsOf("mover")).toEqual([])
      expect(lastAudit()).toMatchObject({
        action : "admin_user.scopes_updated",
        entityId: "mover",
        changes: {
          before: { scopes: [from], permissions: ["merchants:outlets:read", "merchants:accounts:ban"] },
          after : { permissions: [] },
        },
      })
      expect(lastAudit().changes.after.scopes[0].scopeType).toBe(to.scopeType)
    })
  }

  it("a COUNTRY identity admin's permitted move inside its country resets grants too", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    await rescope("mover", { scopeType: "CITY", cityId: "msa" }, "idKE")
    expect(grantsOf("mover")).toEqual([])
    expect(scopeOf("mover")).toEqual([{ scopeType: "CITY", countryId: "ke", cityId: "msa" }])
  })

  it("a failure inside the transaction leaves the original scope, grants and audit trail untouched", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.KE, ["merchants:outlets:read"])
    h.failAudit = true
    const before = JSON.stringify(h.store)
    await expect(rescope("mover", { scopeType: "CITY", cityId: "nbo" }, "idG")).rejects.toThrow("audit write failed")
    expect(JSON.stringify(h.store)).toBe(before)
    expect(scopeOf("mover")).toEqual([SCOPE.KE])
    expect(grantsOf("mover")).toEqual(["merchants:outlets:read"])
  })

  it("an unauthorized or invalid scope change clears nothing", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.UG, ["merchants:outlets:read"])
    await refusedWithoutWrites(() => rescope("mover", SCOPE.KE, "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => rescope("voKE", { scopeType: "COUNTRY", countryId: "ug" }, "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => rescope("voKE", { scopeType: "CITY", cityId: "ksm" }, "idKE"), "CITY_INACTIVE")
    await refusedWithoutWrites(() => rescope("mover", { scopeType: "CITY", cityId: "kla" }, "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.updateAdminUserScopes({ adminUserId: "voKE", scopes: [] }, "idKE"), "SCOPE_REQUIRED")
  })

  it("naming the scope the target already holds is refused rather than wiping its grants", async () => {
    addAdmin("stayer", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    await refusedWithoutWrites(() => rescope("stayer", { scopeType: "CITY", cityId: "nbo" }, "idG"), "NO_CHANGE")
  })

  it("old grants come back only through an authorized grant: identity admins cannot, the role's superior can", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    await rescope("mover", { scopeType: "CITY", cityId: "msa" }, "idKE")
    await refusedWithoutWrites(() => grant("mover", ["merchants:outlets:read"], "idKE"), "ROLE_NOT_MANAGEABLE")
    await grant("mover", ["merchants:outlets:read"], "voLeadKE")
    expect(grantsOf("mover")).toEqual(["merchants:outlets:read"])
  })
})

// ─── Concurrency ─────────────────────────────────────────────────────────────

describe("concurrent changes", () => {
  it("a change that loses the target's version race is refused and rolled back", async () => {
    h.loseVersionRace = true
    await refusedWithoutWrites(() => grant("voKE", ["merchants:outlets:read"], "super"), "CONCURRENT_MODIFICATION")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voKE", roleId: roleId("finance") }, "idG"), "CONCURRENT_MODIFICATION")
    await refusedWithoutWrites(() => rescope("voKE", { scopeType: "CITY", cityId: "nbo" }, "idG"), "CONCURRENT_MODIFICATION")
  })

  it("a grant is refused if the TARGET changed (role or scope) after it was authorized", async () => {
    h.loseVersionFor = "voNBO"
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadKE"), "CONCURRENT_MODIFICATION")
  })

  it("a grant is refused if the ACTOR changed (their own authority revoked) after it was read", async () => {
    h.loseVersionFor = "voLeadKE"
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadKE"), "CONCURRENT_MODIFICATION")
    h.loseVersionFor = "idG"
    await refusedWithoutWrites(() => rescope("voKE", { scopeType: "CITY", cityId: "nbo" }, "idG"), "CONCURRENT_MODIFICATION")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [SCOPE.KE]), "CONCURRENT_MODIFICATION")
  })

  it("every successful assignment moves both versions, so a decision made before it can no longer commit", async () => {
    const actorBefore  = userOf("voLeadKE").updatedAt.getTime()
    const targetBefore = userOf("voNBO").updatedAt.getTime()
    await grant("voNBO", ["merchants:outlets:read"], "voLeadKE")
    expect(userOf("voLeadKE").updatedAt.getTime()).toBeGreaterThan(actorBefore)
    expect(userOf("voNBO").updatedAt.getTime()).toBeGreaterThan(targetBefore)
  })
})

// ─── 13–14. Malformed input fails safely ─────────────────────────────────────

describe("malformed input", () => {
  const put = (keys: unknown) => () => grant("voKE", keys, "super")

  it("13a. invalid, duplicate, unknown and inactive permission keys", async () => {
    await refusedWithoutWrites(put("merchants:outlets:read"), "INVALID_PERMISSION_KEYS")
    await refusedWithoutWrites(put(undefined), "INVALID_PERMISSION_KEYS")
    await refusedWithoutWrites(put([42]), "INVALID_PERMISSION_KEYS")
    await refusedWithoutWrites(put(["not a key"]), "INVALID_PERMISSION_KEYS")
    await refusedWithoutWrites(put(["merchants:outlets:read", "merchants:outlets:read"]), "DUPLICATE_PERMISSION_KEYS")
    await refusedWithoutWrites(put(["merchants:nothing:here"]), "PERMISSIONS_OUT_OF_POOL")
    h.store.permissions.find((p) => p.key === "merchants:outlets:read")!.isActive = false
    await refusedWithoutWrites(put(["merchants:outlets:read"]), "PERMISSIONS_OUT_OF_POOL")
  })

  it("13b. invalid roles and scopes", async () => {
    await refusedWithoutWrites(() => svc.createAdminUser({ firstName: "A", lastName: "B", email: "x@example.test", roleId: "role-missing" }, "idG"), "ROLE_NOT_FOUND")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [SCOPE.KE, SCOPE.UG]), "SINGLE_SCOPE_REQUIRED")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [null]), "SINGLE_SCOPE_REQUIRED")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", "GLOBAL"), "SINGLE_SCOPE_REQUIRED")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [{ scopeType: "REGION" }]), "INVALID_SCOPE_SHAPE")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [{ scopeType: "COUNTRY", countryId: { in: ["ke"] } }]), "INVALID_SCOPE_SHAPE")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [{ scopeType: "COUNTRY", countryId: "zz" }]), "COUNTRY_NOT_FOUND")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [{ scopeType: "CITY", cityId: "zz" }]), "CITY_NOT_FOUND")
    await refusedWithoutWrites(() => create("idKE", "merchant_ops", [{ scopeType: "CITY", cityId: "ksm" }]), "CITY_INACTIVE")
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [{ scopeType: "CITY", cityId: "kla", countryId: "ke" }]), "COUNTRY_MISMATCH")
  })

  it("13c. duplicate email and a nonexistent target", async () => {
    await refusedWithoutWrites(() => svc.createAdminUser({ firstName: "A", lastName: "B", email: "VOKE@example.test", roleId: roleId("finance"), scopes: [SCOPE.KE] as never }, "idG"), "DUPLICATE_EMAIL")
    await refusedWithoutWrites(() => grant("ghost", [], "super"), "USER_NOT_FOUND")
  })

  it("14. an inactive actor is refused", async () => {
    userOf("idG").status = "suspended"
    await refusedWithoutWrites(() => create("idG", "merchant_ops", [SCOPE.KE]), "ACTOR_NOT_ACTIVE")
    userOf("voLeadKE").status = "suspended"
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadKE"), "ACTOR_NOT_ACTIVE")
  })
})

// ─── Lifecycle authority is not widened ──────────────────────────────────────

describe("lifecycle authority: the actor's key + scope containment", () => {
  it("a same-country identity colleague may be suspended or re-roled — no peer rule; a broader or foreign target may not", async () => {
    await svc.suspendAdminUser("idKE2", "reason", "idKE")
    expect(userOf("idKE2").status).toBe("suspended")
    await svc.updateAdminUserRole({ adminUserId: "idKE3", roleId: roleId("finance") }, "idKE")
    expect(userOf("idKE3").roleId).toBe(roleId("finance"))
    await refusedWithoutWrites(() => svc.suspendAdminUser("idG", "reason", "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => svc.suspendAdminUser("voUG", "reason", "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => rescope("idKE2", { scopeType: "GLOBAL" }, "idKE"), "SCOPE_FORBIDDEN")
  })

  it("a designated superior gains no lifecycle, role or scope authority from the management key", async () => {
    await refusedWithoutWrites(() => svc.suspendAdminUser("voNBO", "reason", "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.deactivateAdminUser("voNBO", "reason", "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voNBO", roleId: roleId("finance") }, "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.sendAdminInvitation("voNBO", "voLeadKE"), "FORBIDDEN")
  })

  it("an identity admin keeps its existing lifecycle authority over other roles inside its scope", async () => {
    await svc.suspendAdminUser("voNBO", "reason", "idKE")
    expect(userOf("voNBO").status).toBe("suspended")
  })
})

// ─── 15. Super admin immutability ────────────────────────────────────────────

describe("super admin protection", () => {
  it("15. no ERP operation creates, edits, re-scopes, suspends or deactivates a super admin", async () => {
    await refusedWithoutWrites(() => create("idG", "super_admin", [{ scopeType: "GLOBAL" }]), "INVALID_ROLE")
    await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "voKE", roleId: roleId("super_admin") }, "super"), "INVALID_ROLE")
    for (const actor of ["idG", "super"]) {
      await refusedWithoutWrites(() => grant("super2", [], actor), "SUPER_ADMIN_PROTECTED")
      await refusedWithoutWrites(() => svc.updateAdminUserRole({ adminUserId: "super2", roleId: roleId("finance") }, actor), "SUPER_ADMIN_PROTECTED")
      await refusedWithoutWrites(() => rescope("super2", SCOPE.KE, actor), "SUPER_ADMIN_PROTECTED")
      await refusedWithoutWrites(() => svc.suspendAdminUser("super2", "reason", actor), "SUPER_ADMIN_PROTECTED")
      await refusedWithoutWrites(() => svc.deactivateAdminUser("super2", "reason", actor), "SUPER_ADMIN_PROTECTED")
      await refusedWithoutWrites(() => svc.sendAdminInvitation("super2", actor), "SUPER_ADMIN_PROTECTED")
    }
  })
})

// ─── Recovery / bootstrap ────────────────────────────────────────────────────

describe("recovery and bootstrap (admin_users:permissions:recover)", () => {
  it("the recovery key is in the identity pool only (and super_admin's, which holds everything) — never automatically granted", () => {
    const holders = Object.entries(ROLE_POOLS).filter(([, keys]) => keys.includes(RECOVER)).map(([role]) => role).sort()
    expect(holders).toEqual(["identity_admin", "super_admin"])
  })

  it("BOOTSTRAP: a COUNTRY identity admin creates a department's first lead and gives it the whole pool it does not hold", async () => {
    const lead = await create("idKE", "merchant_ops", [SCOPE.KE])
    await recover(lead.id, VO_POOL, "idKE")
    expect(grantsOf(lead.id)).toEqual([...VO_POOL].sort())
    expect(lastAudit()).toMatchObject({ action: "admin_user.permissions_updated", entityId: lead.id, metadata: { mode: "recovery" } })
    // The identity admin holds none of the operational keys it just assigned …
    expect(grantsOf("idKE").filter((k) => k.startsWith("merchants:meals:") || k.startsWith("merchants:outlets:"))).toEqual([])
    // … and once the lead is active it delegates by ordinary ownership.
    userOf(lead.id).status = "active"
    await grant("voNBO", ["merchants:meals:read"], lead.id)
    expect(grantsOf("voNBO")).toEqual(["merchants:meals:read"])
  })

  it("…a GLOBAL identity admin does the same in any country, at any tier", async () => {
    await recover("voUG", VO_POOL, "idG")
    await recover("voKLA", ["merchants:meals:read"], "idG")
    expect(grantsOf("voUG")).toEqual([...VO_POOL].sort())
    expect(grantsOf("voKLA")).toEqual(["merchants:meals:read"])
  })

  it("RECOVERY: the only lead has gone — strip them, empower a colleague; the recovery key stays with the identity admin", async () => {
    await svc.suspendAdminUser("voLeadKE", "left the company", "idKE")
    await recover("voLeadKE", [], "idKE")
    expect(grantsOf("voLeadKE")).toEqual([])
    await recover("voPlainKE", VO_POOL, "idKE")
    expect(grantsOf("voPlainKE")).toContain(MANAGE)
    expect(grantsOf("idKE")).toContain(RECOVER)
    // a selected subset is just as valid
    await recover("voKE", ["merchants:meals:read", "merchants:meals:moderate"], "idKE")
    expect(grantsOf("voKE")).toEqual(["merchants:meals:moderate", "merchants:meals:read"])
  })

  it("never outside the actor's scope, the target's pool, or for yourself", async () => {
    await refusedWithoutWrites(() => recover("voUG", ["merchants:meals:read"], "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => recover("voG3", ["merchants:meals:read"], "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => recover("voKE", ["customers:accounts:suspend"], "idKE"), "PERMISSIONS_OUT_OF_POOL")
    await refusedWithoutWrites(() => recover("idKE", ID_POOL, "idKE"), "SELF_ACTION_FORBIDDEN")
  })

  it("never a super_admin, and never a role that can itself hold the recovery key (no minting recoverers)", async () => {
    await refusedWithoutWrites(() => recover("super2", [], "idG"), "SUPER_ADMIN_PROTECTED")
    await refusedWithoutWrites(() => recover("idKE3", ID_POOL, "idKE"), "RECOVERY_ROLE_PROTECTED")
    await refusedWithoutWrites(() => recover("idKE3", [RECOVER], "idG"), "RECOVERY_ROLE_PROTECTED")
  })

  it("is independently gated: an identity admin without the recovery grant cannot recover, even with the management key", async () => {
    addAdmin("idKEmgr", "identity_admin", SCOPE.KE, ID_POOL.filter((k) => k !== RECOVER))
    await refusedWithoutWrites(() => recover("voKE", ["merchants:meals:read"], "idKEmgr"), "FORBIDDEN")
    // and ordinary delegation never crosses into another department
    await refusedWithoutWrites(() => grant("voKE", ["merchants:meals:read"], "idKEmgr"), "ROLE_NOT_MANAGEABLE")
  })

  it("respects the target's status and the version locks like every other assignment", async () => {
    userOf("voKE").status = "deactivated"
    await refusedWithoutWrites(() => recover("voKE", ["merchants:meals:read"], "idKE"), "INVALID_STATUS")
    h.loseVersionFor = "voNBO"
    await refusedWithoutWrites(() => recover("voNBO", ["merchants:meals:read"], "idKE"), "CONCURRENT_MODIFICATION")
  })

  it("a role or scope change still clears what recovery granted", async () => {
    await recover("voKE", VO_POOL, "idKE")
    await rescope("voKE", { scopeType: "CITY", cityId: "nbo" }, "idKE")
    expect(grantsOf("voKE")).toEqual([])
  })
})

// ─── Geography: an inactive city confers nothing ─────────────────────────────

describe("inactive city scope", () => {
  it("a CITY admin whose city is switched off holds no effective permissions — refused as an actor", async () => {
    addAdmin("idKEcity", "identity_admin", SCOPE.KE, ID_POOL)
    h.store.cities.find((c) => c.id === "nbo")!.status = "INACTIVE"
    // voLeadNBO's grants are untouched, but none is effective.
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadNBO"), "FORBIDDEN")
    // It stays reachable as a TARGET, so it can be repaired (re-scoped into an active city).
    await rescope("voLeadNBO", { scopeType: "CITY", cityId: "msa" }, "idKEcity")
    expect(scopeOf("voLeadNBO")).toEqual([{ scopeType: "CITY", countryId: "ke", cityId: "msa" }])
  })
})

// ─── Lifecycle integrity ─────────────────────────────────────────────────────

describe("lifecycle integrity", () => {
  it("a resend that races the activation webhook never sets an active account back to invited", async () => {
    addAdmin("newbie", "merchant_ops", SCOPE.KE, [], "invited")
    vi.mocked(ClerkAdminStateService.createInvitation).mockImplementationOnce(async () => {
      userOf("newbie").status = "active" // the webhook lands while Clerk is answering
      return {} as never
    })
    await expect(svc.sendAdminInvitation("newbie", "idKE")).rejects.toMatchObject({ code: "STATUS_CHANGED" })
    expect(userOf("newbie").status).toBe("active")
  })

  it("an ordinary resend still moves pending → invited", async () => {
    addAdmin("newbie", "merchant_ops", SCOPE.KE, [], "pending")
    await svc.sendAdminInvitation("newbie", "idKE")
    expect(userOf("newbie").status).toBe("invited")
    expect(userOf("newbie").invitationSentCount).toBe(1)
  })

  it("a suspension decided against a status that changed meanwhile is refused, not applied", async () => {
    userOf("voKE").externalAuthId = "clerk_voKE"
    vi.mocked(ClerkAdminStateService.banUser).mockImplementationOnce(async () => {
      userOf("voKE").status = "deactivated"
      return {} as never
    })
    await expect(svc.suspendAdminUser("voKE", "reason", "idKE")).rejects.toMatchObject({ code: "STATUS_CHANGED" })
    expect(userOf("voKE").status).toBe("deactivated")
  })

  it("suspension freezes grants and reinstatement restores them", async () => {
    await svc.suspendAdminUser("voLeadKE", "leave", "idKE")
    expect(grantsOf("voLeadKE")).toEqual([...VO_LEAD].sort())
    await refusedWithoutWrites(() => grant("voNBO", ["merchants:outlets:read"], "voLeadKE"), "ACTOR_NOT_ACTIVE")
    await svc.reinstateAdminUser("voLeadKE", "idKE")
    await grant("voNBO", ["merchants:outlets:read"], "voLeadKE")
    expect(grantsOf("voNBO")).toEqual(["merchants:outlets:read"])
  })

  it("REACTIVATION: deactivated → pending, no grants, no identity link, a new invitation required", async () => {
    await svc.deactivateAdminUser("voLeadKE", "left", "idKE")
    expect(grantsOf("voLeadKE")).toEqual([])
    h.store.grants.push({ id: "late", adminUserId: "voLeadKE", permissionId: permId("merchants:meals:read"), grantedById: "seed" })
    await svc.reactivateAdminUser("voLeadKE", "idKE")
    expect(userOf("voLeadKE")).toMatchObject({ status: "pending", externalAuthId: null, deactivatedAt: null, invitationSentAt: null })
    expect(grantsOf("voLeadKE")).toEqual([])
    expect(scopeOf("voLeadKE")).toEqual([SCOPE.KE])
    await svc.sendAdminInvitation("voLeadKE", "idKE")
    expect(userOf("voLeadKE").status).toBe("invited")
  })

  it("…only from deactivated, only with the reinstate key, only inside your scope", async () => {
    await refusedWithoutWrites(() => svc.reactivateAdminUser("voKE", "idKE"), "INVALID_STATUS")
    userOf("voUG").status = "deactivated"
    await refusedWithoutWrites(() => svc.reactivateAdminUser("voUG", "idKE"), "SCOPE_FORBIDDEN")
    userOf("voNBO").status = "deactivated"
    await refusedWithoutWrites(() => svc.reactivateAdminUser("voNBO", "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => svc.reactivateAdminUser("super2", "idG"), "SUPER_ADMIN_PROTECTED")
  })
})

// ─── Reads: one geographic rule, server-computed capabilities ────────────────

describe("reads use the same eligibility rule as writes", () => {
  const ids = (r: { users: Array<{ id: string }> }) => r.users.map((u) => u.id).sort()
  const KE_SCOPE = { tier: "COUNTRY" as const, countryId: "ke", cityId: null }

  it("a COUNTRY actor lists its country's COUNTRY and CITY admins — not GLOBAL, not another country", async () => {
    const list = await svc.listAdminUsers({ pageSize: 100 }, KE_SCOPE)
    expect(ids(list)).toContain("voNBO")
    expect(ids(list)).toContain("idKE2")
    for (const outside of ["voUG", "voKLA", "voG", "idG", "super"]) expect(ids(list)).not.toContain(outside)
    // every listed admin is one the pure rule accepts, and vice versa
    const all = await svc.listAdminUsers({ pageSize: 100 }, { tier: "GLOBAL", countryId: null, cityId: null })
    expect(all.total).toBe(h.store.users.length)
  })

  it("…the country filter narrows INSIDE the actor's scope, never widening it (AND, not a second `scopes` key)", async () => {
    const list = await svc.listAdminUsers({ countryId: "ug", pageSize: 100 }, KE_SCOPE)
    expect(list.users).toEqual([])
  })

  it("an invalid actor scope lists nothing", async () => {
    expect((await svc.listAdminUsers({}, null)).users).toEqual([])
  })

  it("detail: out of scope is a 404, in scope carries capabilities computed by the mutation checks", async () => {
    await expect(svc.getAdminUser("voUG", "idKE")).rejects.toMatchObject({ code: "USER_NOT_FOUND" })
    const vo = await svc.getAdminUser("voNBO", "idKE")
    expect(vo.capabilities).toMatchObject({ suspend: true, reinstate: false, changeRole: true, changeScope: true, deactivate: true, delegation: false, recovery: true })
    const self = await svc.getAdminUser("idKE", "idKE")
    expect(self.capabilities).toMatchObject({ suspend: false, changeRole: false, recovery: false, delegation: false })
    const colleague = await svc.getAdminUser("idKE2", "idKE")
    expect(colleague.capabilities).toMatchObject({ suspend: true, delegation: true, recovery: false })
  })

  it("permission options: a lead sees its own department in its scope, movable = the keys it holds", async () => {
    const opts = await svc.getPermissionOptions("voNBO", "voLeadKE")
    expect(opts.delegation.allowed).toBe(true)
    expect(opts.delegation.movable).toEqual([...VO_LEAD].filter((k) => VO_POOL.includes(k)).sort())
    expect(opts.recovery.allowed).toBe(false)
    await expect(svc.getPermissionOptions("finKE", "voLeadKE")).rejects.toMatchObject({ code: "USER_NOT_FOUND" })
    await expect(svc.getPermissionOptions("voUG", "voLeadKE")).rejects.toMatchObject({ code: "USER_NOT_FOUND" })
  })

  it("permission options: an identity admin with the recovery key may move the WHOLE target pool under recovery", async () => {
    const opts = await svc.getPermissionOptions("voKE", "idKE")
    expect(opts.delegation).toMatchObject({ allowed: false, code: "ROLE_NOT_MANAGEABLE" })
    expect(opts.recovery.allowed).toBe(true)
    expect(opts.recovery.movable).toEqual([...VO_POOL].sort())
  })

  it("delegable list: exactly the admins the write would accept", async () => {
    const lead = await svc.listDelegableAdmins({ pageSize: 100 }, "voLeadKE")
    expect(ids(lead)).toEqual(["voKE", "voLeadKE2", "voLeadNBO", "voNBO", "voPlainKE"].sort())
    for (const u of lead.users) expect(u.delegation).toBe(true)
    const recovery = await svc.listDelegableAdmins({ mode: "recovery", pageSize: 100 }, "idKE")
    expect(ids(recovery)).toEqual(["ccKE", "finKE", "voKE", "voLeadKE", "voLeadKE2", "voLeadNBO", "voNBO", "voPlainKE"].sort())
  })
})

// ─── The directory list: scope, filters, counts ──────────────────────────────

describe("directory list and status counts", () => {
  const ids = (r: { users: Array<{ id: string }> }) => r.users.map((u) => u.id).sort()
  const KE_SCOPE  = { tier: "COUNTRY" as const, countryId: "ke", cityId: null }
  const UG_SCOPE  = { tier: "COUNTRY" as const, countryId: "ug", cityId: null }
  const NBO_SCOPE = { tier: "CITY" as const, countryId: "ke", cityId: "nbo" }
  const GLOBAL    = { tier: "GLOBAL" as const, countryId: null, cityId: null }

  beforeEach(() => {
    userOf("voKE").status  = "suspended"
    userOf("voNBO").status = "pending"
    userOf("finKE").status = "invited"
    userOf("ccKE").status  = "deactivated"
    userOf("voUG").status  = "suspended"
    userOf("voKLA").status = "pending"
  })

  it("counts only the actor's country — another country's admins are never counted", async () => {
    const { statusCounts, total } = await svc.listAdminUsers({ pageSize: 100 }, KE_SCOPE)
    expect(statusCounts).toEqual({ total: 12, pending: 1, invited: 1, active: 8, suspended: 1, deactivated: 1 })
    expect(total).toBe(12)
    const ug = await svc.listAdminUsers({ pageSize: 100 }, UG_SCOPE)
    expect(ids(ug)).toEqual(["idUG", "voKLA", "voUG"])
    expect(ug.statusCounts).toEqual({ total: 3, pending: 1, invited: 0, active: 1, suspended: 1, deactivated: 0 })
  })

  it("a CITY actor sees and counts only its own city", async () => {
    const nbo = await svc.listAdminUsers({ pageSize: 100 }, NBO_SCOPE)
    expect(ids(nbo)).toEqual(["idNBO", "voLeadNBO", "voNBO"])
    expect(nbo.statusCounts).toMatchObject({ total: 3, pending: 1, active: 2 })
  })

  it("GLOBAL counts everyone except the system account", async () => {
    const all = await svc.listAdminUsers({ pageSize: 100 }, GLOBAL)
    expect(all.statusCounts.total).toBe(h.store.users.length)
  })

  it("filters narrow the rows inside the scope and never change the counts", async () => {
    const suspended = await svc.listAdminUsers({ status: "suspended", pageSize: 100 }, KE_SCOPE)
    expect(ids(suspended)).toEqual(["voKE"])
    expect(suspended.total).toBe(1)
    expect(suspended.statusCounts.total).toBe(12)
    const foreign = await svc.listAdminUsers({ countryId: "ug", status: "suspended", pageSize: 100 }, KE_SCOPE)
    expect(foreign.users).toEqual([])
    expect(foreign.statusCounts.suspended).toBe(1)
    const searched = await svc.listAdminUsers({ search: "voUG", pageSize: 100 }, KE_SCOPE)
    expect(searched.users).toEqual([])
    const cityInCountry = await svc.listAdminUsers({ countryId: "ke", pageSize: 100 }, NBO_SCOPE)
    expect(ids(cityInCountry)).toEqual(["idNBO", "voLeadNBO", "voNBO"])
  })

  it("an unknown status filter is refused, not passed to the database", async () => {
    await expect(svc.listAdminUsers({ status: "everyone" }, KE_SCOPE)).rejects.toMatchObject({ code: "INVALID_STATUS_FILTER" })
  })

  it("malformed paging falls back to sane values", async () => {
    const r = await svc.listAdminUsers({ page: Number.NaN, pageSize: 5000 }, KE_SCOPE)
    expect(r).toMatchObject({ page: 1, pageSize: 100 })
  })

  it("an invalid actor scope fails closed: no rows and every count zero", async () => {
    const r = await svc.listAdminUsers({ pageSize: 100 }, null)
    expect(r.users).toEqual([])
    expect(r.statusCounts).toEqual({ total: 0, pending: 0, invited: 0, active: 0, suspended: 0, deactivated: 0 })
  })
})

// ─── Self-protection on lifecycle actions ────────────────────────────────────

describe("no administrator suspends or deactivates themselves", () => {
  it("self-suspension and self-deactivation are refused and write nothing", async () => {
    vi.mocked(ClerkAdminStateService.banUser).mockClear()
    vi.mocked(ClerkAdminStateService.deleteUser).mockClear()
    await refusedWithoutWrites(() => svc.suspendAdminUser("idKE", "testing", "idKE"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => svc.deactivateAdminUser("idKE", "testing", "idKE"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => svc.suspendAdminUser("idG", "testing", "idG"), "SELF_ACTION_FORBIDDEN")
    expect(ClerkAdminStateService.banUser).not.toHaveBeenCalled()
    expect(ClerkAdminStateService.deleteUser).not.toHaveBeenCalled()
  })

  it("the same actor still suspends and deactivates an eligible colleague", async () => {
    await svc.suspendAdminUser("idKE2", "on leave", "idKE")
    expect(userOf("idKE2").status).toBe("suspended")
    await svc.deactivateAdminUser("voKE", "left the company", "idKE")
    expect(userOf("voKE").status).toBe("deactivated")
  })

  it("the detail read marks the actor's own record and offers no lifecycle action on it", async () => {
    const self = await svc.getAdminUser("idKE", "idKE")
    expect(self.isSelf).toBe(true)
    expect(self.capabilities).toMatchObject({ suspend: false, deactivate: false, reinstate: false, manageAvailability: false })
    expect((await svc.getAdminUser("idKE2", "idKE")).isSelf).toBe(false)
  })
})

// ─── Created by vs invitation sent by ────────────────────────────────────────

describe("account attribution", () => {
  it("creation records the creator and NO invitation sender", async () => {
    const user = await create("idKE", "merchant_ops", [SCOPE.KE])
    expect(userOf(user.id)).toMatchObject({ createdById: "idKE" })
    expect(userOf(user.id).invitationSentById ?? null).toBeNull()
    const detail = await svc.getAdminUser(user.id, "idG")
    expect(detail.createdBy).toMatchObject({ id: "idKE" })
    expect(detail.invitationSentBy).toBeNull()
  })

  it("the invitation sender is whoever sent it — not the creator — and a resend updates it", async () => {
    const user = await create("idKE", "merchant_ops", [SCOPE.KE])
    await svc.sendAdminInvitation(user.id, "idKE2")
    expect(userOf(user.id)).toMatchObject({ createdById: "idKE", invitationSentById: "idKE2", status: "invited" })
    await svc.sendAdminInvitation(user.id, "idG")
    expect(userOf(user.id)).toMatchObject({ createdById: "idKE", invitationSentById: "idG", invitationSentCount: 2 })
    const detail = await svc.getAdminUser(user.id, "idKE")
    expect(detail.createdBy?.id).toBe("idKE")
    expect(detail.invitationSentBy?.id).toBe("idG")
  })

  it("reactivation clears the invitation sender together with the invitation", async () => {
    const user = await create("idKE", "merchant_ops", [SCOPE.KE])
    await svc.sendAdminInvitation(user.id, "idKE2")
    userOf(user.id).status = "active"
    await svc.deactivateAdminUser(user.id, "left", "idKE")
    await svc.reactivateAdminUser(user.id, "idKE")
    expect(userOf(user.id)).toMatchObject({ status: "pending", invitationSentAt: null, invitationSentById: null, createdById: "idKE" })
  })
})

// ─── The router: who reaches which endpoint ──────────────────────────────────

describe("router boundary", () => {
  /* The real router behind a stand-in for adminAuthChain: loads the actor from
   * the fake store and sets adminPermissions as loadPermissions does (active
   * grants). */
  const app = express()
  app.use(express.json())
  app.use((req, _res, next) => {
    const actor = h.store.users.find((u) => u.id === req.header("x-actor"))!
    const joined = joinUser(actor)
    ;(req as any).adminUser = joined
    ;(req as any).adminPermissions = joined.permissions.filter((g: Row) => g.permission.isActive).map((g: Row) => g.permission.key)
    next()
  })
  app.use("/users", userRouter)
  app.use((err: any, _req: any, res: any, _next: any) => res.status(err.statusCode ?? 500).json({ code: err.code ?? String(err) }))
  const server = app.listen(0, "127.0.0.1")
  const listening = new Promise<void>((resolve) => server.once("listening", () => resolve()))
  afterAll(() => { server.close() })

  const call = async (method: string, path: string, actor: string, body?: unknown) => {
    await listening.catch(() => undefined)
    const base = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
    const res = await fetch(`${base}${path}`, {
      method, headers: { "content-type": "application/json", "x-actor": actor }, body: body ? JSON.stringify(body) : undefined,
    })
    return { status: res.status, code: res.status >= 400 ? (await res.json() as { code: string }).code : "OK" }
  }

  it("a merchant_ops lead reaches the shared delegation workflow — and nothing else, with no role-name guard involved", async () => {
    expect(await call("GET", "/users/delegable", "voLeadKE")).toEqual({ status: 200, code: "OK" })
    expect(await call("GET", "/users/voNBO/permission-options", "voLeadKE")).toEqual({ status: 200, code: "OK" })
    expect(await call("PUT", "/users/voNBO/permissions", "voLeadKE", { permissionKeys: ["merchants:outlets:read"] })).toEqual({ status: 200, code: "OK" })
    expect(grantsOf("voNBO")).toEqual(["merchants:outlets:read"])
    const before = JSON.stringify(h.store)
    // No profiles:read, no provisioning or lifecycle keys, no recovery key: the key gates close them.
    expect(await call("GET", "/users/voNBO", "voLeadKE")).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("GET", "/users", "voLeadKE")).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("PATCH", "/users/voNBO/scopes", "voLeadKE", { scopes: [SCOPE.MSA] })).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("POST", "/users/voNBO/suspend", "voLeadKE", { reason: "x" })).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("POST", "/users", "voLeadKE", { firstName: "A", lastName: "B", email: "c@example.test", roleId: roleId("merchant_ops") }))
      .toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("PUT", "/users/voNBO/permissions/recovery", "voLeadKE", { permissionKeys: VO_POOL })).toEqual({ status: 403, code: "FORBIDDEN" })
    // Another department's admin, in its own country, is invisible to it.
    expect(await call("GET", "/users/finKE/permission-options", "voLeadKE")).toEqual({ status: 404, code: "USER_NOT_FOUND" })
    expect(JSON.stringify(h.store)).toBe(before)
  })

  it("an identity admin holding the recovery key bootstraps through the recovery route; the mode is the ROUTE's, never the body's", async () => {
    expect(await call("PUT", "/users/voKE/permissions/recovery", "idKE", { permissionKeys: VO_POOL })).toEqual({ status: 200, code: "OK" })
    expect(grantsOf("voKE")).toEqual([...VO_POOL].sort())
    expect(await call("PUT", "/users/voNBO/permissions", "idKE", { permissionKeys: ["merchants:outlets:read"], mode: "recovery" }))
      .toEqual({ status: 400, code: "UNSUPPORTED_FIELD" })
    expect(await call("PUT", "/users/voNBO/permissions", "idKE", { permissionKeys: ["merchants:outlets:read"] }))
      .toEqual({ status: 403, code: "ROLE_NOT_MANAGEABLE" })
  })

  it("a direct API call cannot suspend or deactivate yourself", async () => {
    const before = JSON.stringify(h.store)
    expect(await call("POST", "/users/idKE/suspend", "idKE", { reason: "testing" })).toEqual({ status: 403, code: "SELF_ACTION_FORBIDDEN" })
    expect(await call("POST", "/users/idKE/deactivate", "idKE", { reason: "testing" })).toEqual({ status: 403, code: "SELF_ACTION_FORBIDDEN" })
    expect(JSON.stringify(h.store)).toBe(before)
    expect(await call("POST", "/users/idKE2/suspend", "idKE", { reason: "on leave" })).toEqual({ status: 200, code: "OK" })
  })

  it("without the management key the grant endpoint is closed at the route", async () => {
    const before = JSON.stringify(h.store)
    expect(await call("PUT", "/users/voNBO/permissions", "voPlainKE", { permissionKeys: ["merchants:outlets:read"] })).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(JSON.stringify(h.store)).toBe(before)
  })

  it("a combined scope-and-permissions request is refused before anything is written", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    const before = JSON.stringify(h.store)
    expect(await call("PATCH", "/users/mover/scopes", "idG", { scopes: [SCOPE.MSA], permissionKeys: ["merchants:outlets:read"] }))
      .toEqual({ status: 400, code: "UNSUPPORTED_FIELD" })
    expect(await call("PUT", "/users/mover/permissions", "super", { permissionKeys: ["merchants:outlets:read"], scopes: [SCOPE.MSA] }))
      .toEqual({ status: 400, code: "UNSUPPORTED_FIELD" })
    expect(JSON.stringify(h.store)).toBe(before)
  })

  it("the setup queue is closed without the management or recovery key, and open to a lead", async () => {
    expect(await call("GET", "/users/permission-setup", "voPlainKE")).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("GET", "/users/permission-setup/summary", "ccKE")).toEqual({ status: 403, code: "FORBIDDEN" })
    expect(await call("GET", "/users/permission-setup", "voLeadKE")).toEqual({ status: 200, code: "OK" })
    expect(await call("GET", "/users/permission-setup/summary", "idKE")).toEqual({ status: 200, code: "OK" })
  })

  it("expectedGrants reaches the service through the real controller (a stale editor is refused)", async () => {
    addAdmin("stale", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    const before = JSON.stringify(h.store)
    expect(await call("PUT", "/users/stale/permissions", "voLeadKE", { permissionKeys: [], expectedGrants: [] }))
      .toEqual({ status: 409, code: "PERMISSIONS_CHANGED" })
    expect(JSON.stringify(h.store)).toBe(before)
  })
})

// ─── Pending permission setup ────────────────────────────────────────────────

const setupOf = (id: string) => h.store.setups.find((t) => t.adminUserId === id)
const invite  = (id: string, actor = "idG") => svc.sendAdminInvitation(id, actor)
/** A newly provisioned account whose invitation has been sent. */
async function invited(id: string, role: string, scope: Row): Promise<string> {
  addAdmin(id, role, scope, [], "pending")
  await invite(id)
  return id
}
const queue = (actor: string, lane?: string) => setupSvc.listPermissionSetups({ lane, pageSize: 100 }, actor)
const lanes = async (actor: string) => {
  const q = await queue(actor)
  return Object.fromEntries(["department", "recovery", "oversight"].map((l) => [l, q.setups.filter((t) => t.lane === l).map((t) => t.target.id).sort()]))
}

describe("pending permission setup: lifecycle", () => {
  it("opens only after an invitation is actually sent — not at creation, not on a failed send or a lost race", async () => {
    const user = await create("idKE", "merchant_ops", [SCOPE.KE])
    expect(setupOf(user.id)).toBeUndefined()

    vi.mocked(ClerkAdminStateService.createInvitation).mockRejectedValueOnce(new Error("clerk down"))
    await expect(invite(user.id, "idKE")).rejects.toMatchObject({ code: "CLERK_ERROR" })
    expect(setupOf(user.id)).toBeUndefined()

    vi.mocked(ClerkAdminStateService.createInvitation).mockImplementationOnce(async () => {
      userOf(user.id).status = "deactivated"
      return {} as never
    })
    await expect(invite(user.id, "idKE")).rejects.toMatchObject({ code: "STATUS_CHANGED" })
    expect(setupOf(user.id)).toBeUndefined()

    userOf(user.id).status = "pending"
    await invite(user.id, "idKE")
    expect(setupOf(user.id)).toMatchObject({ status: "PENDING", resolvedAt: null })
  })

  it("a resend never duplicates it or moves its opening time", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    const openedAt = setupOf("hire")!.openedAt
    await invite("hire")
    await invite("hire", "idKE")
    expect(h.store.setups.filter((t) => t.adminUserId === "hire")).toHaveLength(1)
    expect(setupOf("hire")!.openedAt).toEqual(openedAt)
  })

  it("accepting the invitation does not complete it, and nothing is granted automatically", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    userOf("hire").status = "active" // the activation webhook
    expect(setupOf("hire")!.status).toBe("PENDING")
    expect(grantsOf("hire")).toEqual([])
    expect((await lanes("voLeadKE")).department).toEqual(["hire"])
  })

  it("the first non-empty grant completes it and records who; an empty save leaves it pending", async () => {
    await invited("hire", "merchant_ops", SCOPE.NBO)
    await grant("hire", [], "voLeadKE")
    expect(setupOf("hire")!.status).toBe("PENDING")
    await grant("hire", ["merchants:outlets:read"], "voLeadKE")
    expect(setupOf("hire")).toMatchObject({ status: "COMPLETED", resolvedById: "voLeadKE" })
    expect((await queue("voLeadKE")).total).toBe(0)
    expect((await queue("voLeadKE2")).total).toBe(0)
  })

  it("an account that already holds grants when invited gets no task", async () => {
    addAdmin("ready", "merchant_ops", SCOPE.KE, [], "pending")
    await grant("ready", ["merchants:outlets:read"], "voLeadKE")
    await invite("ready")
    expect(setupOf("ready")).toBeUndefined()
  })

  it("two delegates on one task: the first save wins; the second is told, and overwrites nothing", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    await svc.updateAdminUserPermissions({ adminUserId: "hire", permissionKeys: ["merchants:outlets:read"], expectedGrants: [] }, "voLeadKE")
    await refusedWithoutWrites(
      () => svc.updateAdminUserPermissions({ adminUserId: "hire", permissionKeys: ["merchants:meals:read"], expectedGrants: [] }, "voLeadKE2"),
      "PERMISSION_SETUP_COMPLETED",
    )
    // A retry of the winning request is refused the same way: nothing is applied twice.
    await refusedWithoutWrites(
      () => svc.updateAdminUserPermissions({ adminUserId: "hire", permissionKeys: ["merchants:outlets:read"], expectedGrants: [] }, "voLeadKE"),
      "PERMISSION_SETUP_COMPLETED",
    )
    expect(grantsOf("hire")).toEqual(["merchants:outlets:read"])
    expect(setupOf("hire")!.resolvedById).toBe("voLeadKE")
  })

  it("…the stale check runs after authorization, so it reveals nothing to someone who may not assign", async () => {
    await invited("hire", "merchant_ops", SCOPE.UG)
    await grant("hire", ["merchants:outlets:read"], "voG")
    await refusedWithoutWrites(
      () => svc.updateAdminUserPermissions({ adminUserId: "hire", permissionKeys: [], expectedGrants: [] }, "voLeadKE"),
      "SCOPE_FORBIDDEN",
    )
  })

  it("deactivation cancels it; reactivation starts a new cycle that the next invitation opens", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    await svc.deactivateAdminUser("hire", "left", "idKE")
    expect(setupOf("hire")).toMatchObject({ status: "CANCELLED", resolvedById: "idKE" })
    expect((await queue("voLeadKE")).total).toBe(0)
    await svc.reactivateAdminUser("hire", "idKE")
    expect(setupOf("hire")).toBeUndefined()
    await invite("hire", "idKE")
    expect(setupOf("hire")!.status).toBe("PENDING")
  })

  it("a role change re-opens a completed setup, and the audience follows the new role", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    await grant("hire", ["merchants:outlets:read"], "voLeadKE")
    await svc.updateAdminUserRole({ adminUserId: "hire", roleId: roleId("finance") }, "idKE")
    expect(setupOf("hire")).toMatchObject({ status: "PENDING", resolvedById: null })
    expect((await queue("voLeadKE")).total).toBe(0)
    expect((await lanes("idKE")).recovery).toEqual(["hire"])
  })

  it("a scope change re-opens it and moves it to the new scope's audience", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    await grant("hire", ["merchants:outlets:read"], "voLeadKE")
    await rescope("hire", SCOPE.UG, "idG")
    expect(setupOf("hire")!.status).toBe("PENDING")
    expect((await queue("voLeadKE")).total).toBe(0)
    expect((await queue("idKE")).total).toBe(0)
    expect((await lanes("idUG")).recovery).toEqual(["hire"])
  })

  it("a setup still pending when its role changes stays one task", async () => {
    await invited("hire", "merchant_ops", SCOPE.KE)
    await svc.updateAdminUserRole({ adminUserId: "hire", roleId: roleId("finance") }, "idKE")
    expect(h.store.setups.filter((t) => t.adminUserId === "hire")).toHaveLength(1)
    expect(setupOf("hire")!.status).toBe("PENDING")
  })
})

describe("pending permission setup: who sees it", () => {
  beforeEach(async () => {
    await invited("tG",   "merchant_ops", SCOPE.GLOBAL)
    await invited("tKE",  "merchant_ops", SCOPE.KE)
    await invited("tNBO", "merchant_ops", SCOPE.NBO)
    await invited("tUG",  "merchant_ops", SCOPE.UG)
    await invited("fKE",  "finance",    SCOPE.KE)
  })

  it("a GLOBAL lead: its department is GLOBAL targets; lower ones are visible but never counted", async () => {
    expect(await lanes("voG")).toEqual({ department: ["tG"], recovery: [], oversight: ["tKE", "tNBO", "tUG"] })
    expect(await setupSvc.getPermissionSetupSummary("voG")).toEqual({ total: 4, attention: 1 })
  })

  it("a COUNTRY lead: COUNTRY and CITY targets of its role in its country — never GLOBAL, another country or another role", async () => {
    expect(await lanes("voLeadKE")).toEqual({ department: ["tKE", "tNBO"], recovery: [], oversight: [] })
    expect(await setupSvc.getPermissionSetupSummary("voLeadKE")).toEqual({ total: 2, attention: 2 })
  })

  it("a CITY admin holding the management key, or anyone without it, sees nothing", async () => {
    expect(await setupSvc.getPermissionSetupSummary("voLeadNBO")).toEqual({ total: 0, attention: 0 })
    expect(await setupSvc.getPermissionSetupSummary("voPlainKE")).toEqual({ total: 0, attention: 0 })
    expect(await setupSvc.getPermissionSetupSummary("finKE")).toEqual({ total: 0, attention: 0 })
  })

  it("a COUNTRY identity admin recovers in its country only, nudged only where no department lead can act", async () => {
    expect(await lanes("idKE")).toEqual({ department: [], recovery: ["fKE", "tKE", "tNBO"], oversight: [] })
    const q = await queue("idKE")
    expect(q.setups.filter((t) => t.attention).map((t) => t.target.id)).toEqual(["fKE"])
    expect(q.counts).toMatchObject({ total: 3, attention: 1, recovery: 3 })
  })

  it("a GLOBAL identity admin recovers everywhere; Uganda has no country lead, so tUG needs attention too", async () => {
    const q = await queue("idG")
    expect(q.setups.map((t) => t.target.id).sort()).toEqual(["fKE", "tG", "tKE", "tNBO", "tUG"])
    expect(q.setups.filter((t) => t.attention).map((t) => t.target.id).sort()).toEqual(["fKE", "tUG"])
  })

  it("without the recovery key an identity admin has no recovery queue", async () => {
    revoke("idKE", RECOVER)
    expect((await queue("idKE")).total).toBe(0)
  })

  it("super admin oversees every outstanding setup", async () => {
    expect((await queue("super")).setups.map((t) => t.target.id).sort()).toEqual(["fKE", "tG", "tKE", "tNBO", "tUG"])
  })

  it("eligibility is live: when the department's leads are suspended, recovery picks the task up", async () => {
    await svc.suspendAdminUser("voLeadKE", "leave", "idKE")
    await svc.suspendAdminUser("voLeadKE2", "leave", "idKE")
    await expect(queue("voLeadKE")).rejects.toMatchObject({ code: "ACTOR_NOT_ACTIVE" })
    const q = await queue("idKE")
    expect(q.setups.filter((t) => t.attention).map((t) => t.target.id).sort()).toEqual(["fKE", "tKE", "tNBO"])
  })

  it("…and when a lead loses the management key it leaves their queue", async () => {
    revoke("voLeadKE", MANAGE)
    expect((await queue("voLeadKE")).total).toBe(0)
    expect((await lanes("voLeadKE2")).department).toEqual(["tKE", "tNBO"])
  })

  it("a deactivated target leaves every queue", async () => {
    await svc.deactivateAdminUser("tKE", "left", "idKE")
    expect((await lanes("voLeadKE")).department).toEqual(["tNBO"])
    expect((await queue("idG")).setups.map((t) => t.target.id)).not.toContain("tKE")
  })

  it("the lane filter narrows rows but not counts; counts never include what the viewer cannot see", async () => {
    const q = await queue("voG", "department")
    expect(q.setups.map((t) => t.target.id)).toEqual(["tG"])
    expect(q.total).toBe(1)
    expect(q.counts).toEqual({ total: 4, attention: 1, department: 1, recovery: 0, oversight: 3 })
  })

  it("the detail and permission-options reads carry the setup state", async () => {
    expect((await svc.getAdminUser("tKE", "idKE")).permissionSetup).toMatchObject({ status: "PENDING" })
    expect((await svc.getPermissionOptions("tKE", "voLeadKE")).setup).toMatchObject({ status: "PENDING" })
    await grant("tKE", ["merchants:outlets:read"], "voLeadKE")
    expect((await svc.getPermissionOptions("tKE", "voLeadKE")).setup).toMatchObject({ status: "COMPLETED", resolvedBy: { id: "voLeadKE" } })
  })
})

// ─── Editing an account ──────────────────────────────────────────────────────

const editProfile = (targetId: string, fields: Row, actorId: string) =>
  svc.updateAdminUserProfile({ adminUserId: targetId, ...fields }, actorId)
const reassign = (targetId: string, role: string, scope: Row, actorId: string, extra: Row = {}) =>
  svc.updateAdminUserAssignment({ adminUserId: targetId, roleId: roleId(role), scopes: [scope], ...extra }, actorId)

describe("editing a profile (the same authority as create)", () => {
  it("an identity admin edits names and employee ID in its scope, in one audited transaction", async () => {
    await editProfile("voNBO", { firstName: "  Wanjiru ", middleName: "", lastName: "Kamau", employeeId: "EMP-7" }, "idKE")
    expect(userOf("voNBO")).toMatchObject({ firstName: "Wanjiru", middleName: null, lastName: "Kamau", employeeId: "EMP-7" })
    expect(lastAudit()).toMatchObject({
      action : "admin_user.profile_updated",
      changes: { before: { firstName: "voNBO", lastName: "Test", employeeId: null }, after: { firstName: "Wanjiru", lastName: "Kamau", employeeId: "EMP-7" } },
    })
    expect(userOf("voNBO").email).toBe("vonbo@example.test")
  })

  it("only the fields sent are touched, and nothing changed is refused rather than written", async () => {
    await editProfile("voKE", { lastName: "Otieno" }, "idKE")
    expect(userOf("voKE")).toMatchObject({ firstName: "voKE", lastName: "Otieno" })
    await refusedWithoutWrites(() => editProfile("voKE", { lastName: "Otieno" }, "idKE"), "NO_CHANGE")
  })

  it("follows create's scope rules: not outside the actor's scope, not from a CITY actor, not yourself, never a super admin", async () => {
    await refusedWithoutWrites(() => editProfile("voUG", { lastName: "X" }, "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => editProfile("voG", { lastName: "X" }, "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => editProfile("voNBO", { lastName: "X" }, "idNBO"), "FORBIDDEN")
    await refusedWithoutWrites(() => editProfile("idKE", { lastName: "X" }, "idKE"), "SELF_ACTION_FORBIDDEN")
    await refusedWithoutWrites(() => editProfile("super", { lastName: "X" }, "idG"), "SUPER_ADMIN_PROTECTED")
  })

  it("needs the profile-update key: a department lead cannot, an identity admin without it cannot", async () => {
    await refusedWithoutWrites(() => editProfile("voNBO", { lastName: "X" }, "voLeadKE"), "FORBIDDEN")
    revoke("idKE", "admin_users:profiles:update")
    await refusedWithoutWrites(() => editProfile("voNBO", { lastName: "X" }, "idKE"), "FORBIDDEN")
  })

  it("rejects blank required names, over-long values, a taken employee ID and deactivated accounts", async () => {
    await refusedWithoutWrites(() => editProfile("voKE", { firstName: "   " }, "idKE"), "INVALID_FIELD")
    await refusedWithoutWrites(() => editProfile("voKE", { lastName: "x".repeat(101) }, "idKE"), "INVALID_FIELD")
    userOf("voNBO").employeeId = "EMP-1"
    await refusedWithoutWrites(() => editProfile("voKE", { employeeId: "EMP-1" }, "idKE"), "DUPLICATE_EMPLOYEE_ID")
    userOf("voKE").status = "deactivated"
    await refusedWithoutWrites(() => editProfile("voKE", { lastName: "New" }, "idKE"), "INVALID_STATUS")
  })

  it("a form loaded before someone else's change cannot overwrite it", async () => {
    const loadedAt = userOf("voKE").updatedAt.toISOString()
    await editProfile("voKE", { lastName: "First", expectedUpdatedAt: loadedAt }, "idKE")
    await refusedWithoutWrites(() => editProfile("voKE", { lastName: "Second", expectedUpdatedAt: loadedAt }, "idKE2"), "ACCOUNT_CHANGED")
    expect(userOf("voKE").lastName).toBe("First")
  })

  it("the detail read offers the edit only where the write would accept it", async () => {
    expect((await svc.getAdminUser("voNBO", "idKE")).capabilities.editProfile).toBe(true)
    expect((await svc.getAdminUser("idKE", "idKE")).capabilities.editProfile).toBe(false)
    expect((await svc.getAdminUser("voNBO", "voLeadKE")).capabilities.editProfile).toBe(false)
  })
})

describe("changing role and scope together", () => {
  it("applies a move that depends on order when done in steps: a city colleague becomes a country identity admin", async () => {
    addAdmin("mover", "merchant_ops", SCOPE.NBO, ["merchants:outlets:read"])
    await expect(svc.updateAdminUserRole({ adminUserId: "mover", roleId: roleId("identity_admin") }, "idKE")).rejects.toMatchObject({ code: "SCOPE_ROLE_MISMATCH" })
    await reassign("mover", "identity_admin", SCOPE.KE, "idKE")
    expect(userOf("mover").roleId).toBe(roleId("identity_admin"))
    expect(scopeOf("mover")).toEqual([SCOPE.KE])
    expect(grantsOf("mover")).toEqual([])
    expect(lastAudit()).toMatchObject({ action: "admin_user.assignment_updated", metadata: { roleChanged: true, scopeChanged: true } })
  })

  it("clears grants once and re-opens a completed setup", async () => {
    await invited("hire2", "merchant_ops", SCOPE.KE)
    await grant("hire2", ["merchants:outlets:read"], "voLeadKE")
    await reassign("hire2", "merchant_ops", SCOPE.NBO, "idKE")
    expect(grantsOf("hire2")).toEqual([])
    expect(setupOf("hire2")!.status).toBe("PENDING")
  })

  it("validates the PAIR, the actor's scope, and refuses no-ops, stale forms and deactivated accounts", async () => {
    await refusedWithoutWrites(() => reassign("voKE", "identity_admin", SCOPE.NBO, "idKE"), "INVALID_SCOPE_FOR_ROLE")
    await refusedWithoutWrites(() => reassign("voKE", "merchant_ops", SCOPE.UG, "idKE"), "SCOPE_FORBIDDEN")
    await refusedWithoutWrites(() => reassign("voKE", "merchant_ops", SCOPE.KE, "idKE"), "NO_CHANGE")
    await refusedWithoutWrites(() => reassign("voKE", "merchant_ops", SCOPE.NBO, "idKE", { expectedUpdatedAt: new Date(0).toISOString() }), "ACCOUNT_CHANGED")
    await refusedWithoutWrites(() => reassign("voKE", "super_admin", SCOPE.GLOBAL, "idG"), "INVALID_ROLE")
    userOf("voKE").status = "deactivated"
    await refusedWithoutWrites(() => reassign("voKE", "merchant_ops", SCOPE.NBO, "idKE"), "INVALID_STATUS")
  })

  it("is provisioning authority: a department lead cannot, a CITY actor cannot", async () => {
    await refusedWithoutWrites(() => reassign("voNBO", "merchant_ops", SCOPE.MSA, "voLeadKE"), "FORBIDDEN")
    await refusedWithoutWrites(() => reassign("voNBO", "merchant_ops", SCOPE.MSA, "idNBO"), "FORBIDDEN")
  })
})
