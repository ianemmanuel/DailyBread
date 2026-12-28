/*
 * Smoke test — ONE ADMIN → ONE SCOPE, against the DEV DATABASE.
 *
 *   1. the database refuses a second scope row and a malformed row
 *   (2 and 2b, assignment and delegation, moved with admin identity to the
 *   Go backend in 8F-2; its dual run and live check cover them)
 *   3. the scope the real middleware derives from real rows. What each scope
 *      reaches (items, listings, menus) is the Go backend's tests.
 *
 * Builds its own throwaway countries, cities (localities), marketplace areas
 * (Go-owned fixture rows, geographyFixtures.ts) and admin users; cleans up
 * after itself and sweeps strays from an aborted run first. Sends no Clerk
 * calls.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/admin.scope.smoke.ts
 */
import type { Request, Response } from "express"
import { prisma, Prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { buildScopeContext } from "@/modules/admin/middleware/buildScopeContext"
import { loadPermissions } from "@/modules/admin/middleware/loadPermissions"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"
import { insertMarket, rect, sweepGeography, sweepMerchants } from "./geographyFixtures"

const MARKER = "zz-smoke-adminscope"
const TZ     = "Pacific/Kiritimati"

let passed = 0
let failed = 0
function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) { passed++; console.log(`  ok    ${label}`) }
  else { failed++; console.error(`  FAIL  ${label}`, detail ?? "") }
}
async function refusal(p: Promise<unknown>): Promise<string> {
  try { await p; return "NO_ERROR" } catch (e) {
    const err = e as { code?: string; meta?: unknown }
    return err.code ?? String(e)
  }
}

async function sweep() {
  const admins = await prisma.adminUser.findMany({ where: { email: { startsWith: MARKER } }, select: { id: true } })
  await prisma.auditLog.deleteMany({ where: { entityId: { in: admins.map((a) => a.id) } } })
  await prisma.adminUser.deleteMany({ where: { id: { in: admins.map((a) => a.id) } } })
  await sweepGeography(MARKER)
  const merchants = await prisma.merchantAccount.findMany({ where: { businessEmail: { startsWith: MARKER } }, select: { id: true } })
  await sweepMerchants({ id: { in: merchants.map((v) => v.id) } })
  await prisma.merchantApplication.deleteMany({ where: { businessEmail: { startsWith: MARKER } } })
  await prisma.merchantUser.deleteMany({ where: { email: { startsWith: MARKER } } })
  await prisma.city.deleteMany({ where: { name: { startsWith: `${MARKER} ` } } })
  await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
}

/** Exactly what the real chain does: loadAdminUser's include, then
 *  buildScopeContext. */
async function scopeOf(adminUserId: string): Promise<AdminScopeContext> {
  const adminUser = await prisma.adminUser.findUniqueOrThrow({
    where  : { id: adminUserId },
    include: { role: true, scopes: { include: { marketplaceArea: { select: { countryId: true, authorizedAt: true, retiredAt: true } } } } },
  })
  const req = { adminUser } as unknown as Request
  buildScopeContext(req, {} as Response, () => undefined)
  return (req as unknown as { adminScope: AdminScopeContext }).adminScope
}

async function main() {
  console.log("\n── admin single-scope smoke ────────────────────────────────\n")
  await sweep()
  const [merchantOps, superAdmin] = await Promise.all([
    prisma.adminRole.findUniqueOrThrow({ where: { name: "merchant_ops" } }),
    prisma.adminUser.findFirst({ where: { role: { name: "super_admin" }, status: "active" }, select: { id: true } }),
  ])
  if (!superAdmin) { console.error("  SKIPPED — needs a super admin"); return }

  const mkCountry = (tag: string, code: string, cur: string) => prisma.country.create({
    data: {
      name: `ZZ Scope ${tag}`, code, slug: `${MARKER}-${tag}`, currency: cur, currencyCode: cur,
      phoneCode: `+9995${tag === "a" ? 1 : 2}`, timezones: [TZ], status: "ACTIVE", readyForCustomerOperations: true,
    },
  })
  const countryA = await mkCountry("a", "ZZSA", "KES")
  const countryB = await mkCountry("b", "ZZSB", "UGX")
  // Two markets side by side in an empty stretch of the Pacific.
  const mkArea = (tag: string, countryId: string, west: number) => insertMarket({
    id: `${MARKER}-${tag}`, countryId, publicName: `ZZ Scope ${tag}`, timezone: TZ, boundary: rect(west, west + 1), zones: [],
  })
  const areaA1 = await mkArea("a1", countryA.id, -150)
  const areaB1 = await mkArea("b1", countryB.id, -146)

  const mkAdmin = (tag: string, scope: Prisma.AdminUserScopeUncheckedCreateWithoutAdminUserInput) => prisma.adminUser.create({
    data: {
      email: `${MARKER}-${tag}@example.test`, firstName: "Smoke", lastName: tag, roleId: merchantOps.id,
      status: "active", isActive: true, scopes: { create: scope },
    },
  })
  const marketAdmin  = await mkAdmin("market", { scopeType: "MARKET", marketplaceAreaId: areaA1.id, countryId: countryA.id })
  const countryAdmin = await mkAdmin("country", { scopeType: "COUNTRY", countryId: countryA.id })
  const target       = await mkAdmin("target", { scopeType: "COUNTRY", countryId: countryA.id })

  try {
    // ════════════════════════════════════════════════════════════════════
    console.log("  ── 1. the database holds one well-formed scope per admin\n")

    const second = await refusal(prisma.adminUserScope.create({
      data: { adminUserId: target.id, scopeType: "MARKET", marketplaceAreaId: areaB1.id, countryId: countryB.id },
    }))
    check("a second scope row is refused by the unique index", second === "P2002", second)
    const malformed = await refusal(prisma.$executeRaw`
      UPDATE "AdminUserScope" SET "marketplaceAreaId" = ${areaA1.id} WHERE "adminUserId" = ${target.id}`)
    check("a COUNTRY row with a market is refused by the shape check", malformed !== "NO_ERROR", malformed)
    const crossed = await refusal(prisma.$executeRaw`
      UPDATE "AdminUserScope" SET "countryId" = ${countryB.id} WHERE "adminUserId" = ${marketAdmin.id}`)
    check("a MARKET row naming another country than its area's is refused by the composite foreign key", crossed !== "NO_ERROR", crossed)

    // ════════════════════════════════════════════════════════════════════
    console.log("\n  ── 3. the derived scope\n")

    const MARKET  = await scopeOf(marketAdmin.id)
    const COUNTRY = await scopeOf(countryAdmin.id)
    check("MARKET derives tier MARKET, its area, its area's country as a label, and NO countryIds",
      MARKET.tier === "MARKET" && MARKET.marketplaceAreaIds.join() === areaA1.id &&
      MARKET.marketCountryId === countryA.id && MARKET.countryIds.length === 0, MARKET)
    check("COUNTRY derives tier COUNTRY and exactly one country",
      COUNTRY.tier === "COUNTRY" && COUNTRY.countryIds.join() === countryA.id && COUNTRY.marketplaceAreaIds.length === 0, COUNTRY)

    // Revalidated on every request: a retired area gives no scope at all.
    await prisma.$executeRaw`UPDATE "MarketplaceArea" SET "retiredAt" = now() WHERE "id" = ${areaA1.id}`
    const retired = await scopeOf(marketAdmin.id)
    check("a MARKET admin whose area retired derives no scope (tier NONE)", retired.tier === "NONE" && retired.marketplaceAreaIds.length === 0, retired)
    await prisma.$executeRaw`UPDATE "MarketplaceArea" SET "retiredAt" = NULL WHERE "id" = ${areaA1.id}`

    const GLOBAL = await scopeOf(superAdmin.id)
    check("the real super admin derives GLOBAL", GLOBAL.isGlobal && GLOBAL.tier === "GLOBAL")

    // ════════════════════════════════════════════════════════════════════
    console.log("\n  ── 4. effective permissions against real rows (RBAC Phase 2)\n")

    const MOD = "merchants:meals:moderate"
    const [ccRole, superRole] = await Promise.all([
      prisma.adminRole.findUniqueOrThrow({ where: { name: "customer_care" } }),
      prisma.adminRole.findUniqueOrThrow({ where: { name: "super_admin" } }),
    ])
    const mkEff = (tag: string, roleId: string | null, opts: { keys?: string[]; status?: "active" | "suspended"; scope?: boolean } = {}) =>
      prisma.adminUser.create({
        data: {
          email: `${MARKER}-eff-${tag}@example.test`, firstName: "Smoke", lastName: `eff-${tag}`, roleId,
          status: opts.status ?? "active", isActive: (opts.status ?? "active") === "active",
          ...(opts.scope === false ? {} : { scopes: { create: { scopeType: "COUNTRY", countryId: countryA.id } } }),
          permissions: { create: (opts.keys ?? [MOD]).map((key) => ({ permission: { connect: { key } }, grantedBy: { connect: { id: superAdmin.id } } })) },
        },
      })
    const holder       = await mkEff("holder", merchantOps.id)
    await mkEff("stale",        ccRole.id)                         // grant outside customer_care's pool
    await mkEff("no-role",      null)                              // grant row, no role
    await mkEff("pool-only",    merchantOps.id, { keys: [] })        // in the pool, never granted
    await mkEff("suspended",    merchantOps.id, { status: "suspended" })
    await mkEff("no-scope",     merchantOps.id, { scope: false })
    await mkEff("bad-tier",     superRole.id)                      // super_admin must be GLOBAL

    const found = await prisma.adminUser.findMany({
      where : { AND: [effectivelyHoldsWhere(MOD), { email: { startsWith: `${MARKER}-eff-` } }] },
      select: { email: true },
    })
    check("only the real holder qualifies — stale, role-less, pool-only, suspended, scope-less and wrong-tier admins do not",
      found.length === 1 && found[0]!.email === holder.email, found.map((f) => f.email))

    // The real request-time pair, on real rows loaded with loadAdminUser's own include.
    const chainOf = async (tag: string) => {
      const adminUser = await prisma.adminUser.findUniqueOrThrow({
        where  : { email: `${MARKER}-eff-${tag}@example.test` },
        include: {
          role       : { include: { permissions: { select: { permission: { select: { key: true, isActive: true } } } } } },
          permissions: { include: { permission: true } },
          scopes     : { include: { marketplaceArea: { select: { countryId: true, authorizedAt: true, retiredAt: true } } } },
        },
      })
      const req = { adminUser } as unknown as Request & { adminPermissions: string[]; adminScopeValid: boolean }
      buildScopeContext(req, {} as Response, () => undefined)
      loadPermissions(req, {} as Response, () => undefined)
      return req
    }
    const h = await chainOf("holder")
    check("the request chain gives the holder its effective key", h.adminScopeValid && h.adminPermissions.includes(MOD), h.adminPermissions)
    const s = await chainOf("stale")
    check("…and the stale holder nothing, with a valid scope", s.adminScopeValid && s.adminPermissions.length === 0, s.adminPermissions)
    const n = await chainOf("no-scope")
    check("…and the scope-less admin nothing, with an INVALID scope", !n.adminScopeValid && n.adminPermissions.length === 0, n)
    const b = await chainOf("bad-tier")
    check("…and a super_admin outside GLOBAL nothing", !b.adminScopeValid && b.adminPermissions.length === 0, b.adminPermissions)
  } finally {
    await sweep()
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
