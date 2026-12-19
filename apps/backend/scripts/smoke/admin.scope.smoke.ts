/*
 * Smoke test — ONE ADMIN → ONE SCOPE, against the DEV DATABASE.
 *
 *   1. the database refuses a second scope row and a malformed row
 *   (2 and 2b, assignment and delegation, moved with admin identity to the
 *   Go backend in 8F-2; its dual run and live check cover them)
 *   3. the scope the real middleware derives from real rows, applied to the
 *      Meals listing and dish services: MARKET at the outlets Geography
 *      places in its area only, never dish-wide; COUNTRY across its country
 *      only (geography slice 13)
 *
 * Builds its own throwaway countries, cities (localities), marketplace areas
 * (Go-owned fixture rows, geographyFixtures.ts) and admin users; cleans up
 * after itself and sweeps strays from an aborted run first. Sends no Clerk
 * calls. Needs the Go backend running (GO_INTERNAL_URL, INTERNAL_API_SECRET):
 * a MARKET admin's outlets are placed by Geography's point policy.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/admin.scope.smoke.ts
 */
import type { Request, Response } from "express"
import { prisma, Prisma } from "@repo/db"
import { MEAL_REASON_ACTIONS } from "@repo/types/enums"
import type { AdminScopeContext } from "@repo/types/backend"
import { buildScopeContext } from "@/modules/admin/middleware/buildScopeContext"
import { loadPermissions } from "@/modules/admin/middleware/loadPermissions"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"
import { listListingsForAdmin, applyListingControl } from "@/modules/meals/services/listings.service"
import { setMenuItemStatus } from "@/modules/meals/services/moderation.service"
import { listMenusForAdmin, getMenuForAdmin } from "@/modules/meals/services/menus.service"
import { insertMarket, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "zz-smoke-adminscope"
const SMOKE_REASON = `${MARKER}-reason`
/** A predefined reason valid for every meal action (Phase 2.1). */
const R = { code: SMOKE_REASON, merchantMessage: undefined, internalNote: undefined }
const TZ     = "Pacific/Kiritimati"

/* Moderation actions purge the storefront's cache over HTTP
 * (revalidateStorefront, never throws). Answered here so the smoke needs no
 * storefront running — same interception as meals.listings. */
const realFetch = globalThis.fetch
globalThis.fetch = (async (input: Parameters<typeof fetch>[0], init?: RequestInit) => {
  const url = typeof input === "string" ? input : input instanceof URL ? input.href : input.url
  if (url.endsWith("/api/revalidate")) return new Response("{}", { status: 200 })
  return realFetch(input, init)
}) as typeof fetch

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
  await prisma.adminActionReason.deleteMany({ where: { code: { startsWith: MARKER } } })
  const admins = await prisma.adminUser.findMany({ where: { email: { startsWith: MARKER } }, select: { id: true } })
  await prisma.auditLog.deleteMany({ where: { entityId: { in: admins.map((a) => a.id) } } })
  await prisma.adminUser.deleteMany({ where: { id: { in: admins.map((a) => a.id) } } })
  await sweepGeography(MARKER)
  const merchants = await prisma.merchantAccount.findMany({ where: { businessEmail: { startsWith: MARKER } }, select: { id: true } })
  const meals = await prisma.meal.findMany({ where: { outlet: { merchantId: { in: merchants.map((v) => v.id) } } }, select: { id: true } })
  await prisma.auditLog.deleteMany({ where: { entityId: { in: meals.map((m) => m.id) } } })
  await prisma.merchantAccount.deleteMany({ where: { id: { in: merchants.map((v) => v.id) } } })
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
  await prisma.adminActionReason.create({ data: {
    code: SMOKE_REASON, label: "Smoke reason",
    description: "Smoke-test reason explaining this action to the merchant.",
    appliesTo: [...MEAL_REASON_ACTIONS],
  } })

  const [merchantOps, merchantType, superAdmin] = await Promise.all([
    prisma.adminRole.findUniqueOrThrow({ where: { name: "merchant_ops" } }),
    prisma.merchantType.findFirst({ where: { status: "ACTIVE" }, select: { id: true } }),
    // An ACTIVE one: the Meals services' audit rows name a real actor.
    prisma.adminUser.findFirst({ where: { role: { name: "super_admin" }, status: "active" }, select: { id: true } }),
  ])
  if (!merchantType || !superAdmin) { console.error("  SKIPPED — needs an active merchant type and a super admin"); return }

  const mkCountry = (tag: string, code: string, cur: string) => prisma.country.create({
    data: {
      name: `ZZ Scope ${tag}`, code, slug: `${MARKER}-${tag}`, currency: cur, currencyCode: cur,
      phoneCode: `+9995${tag === "a" ? 1 : 2}`, timezones: [TZ], status: "ACTIVE", readyForCustomerOperations: true,
    },
  })
  const countryA = await mkCountry("a", "ZZSA", "KES")
  const countryB = await mkCountry("b", "ZZSB", "UGX")
  const mkCity = (countryId: string, slug: string) => prisma.city.create({
    data: { countryId, name: `${MARKER} ${slug}`, status: "ACTIVE", latitude: 0, longitude: 0 },
  })
  const cityA1 = await mkCity(countryA.id, "a1")
  const cityA2 = await mkCity(countryA.id, "a2")
  const cityB1 = await mkCity(countryB.id, "b1")
  // Three markets side by side in an empty stretch of the Pacific; one point
  // inside each. A City is only a locality: the outlets still name one.
  const mkArea = (tag: string, countryId: string, west: number) => insertMarket({
    id: `${MARKER}-${tag}`, countryId, publicName: `ZZ Scope ${tag}`, timezone: TZ, boundary: rect(west, west + 1), zones: [],
  })
  const areaA1 = await mkArea("a1", countryA.id, -150)
  const areaA2 = await mkArea("a2", countryA.id, -148)
  const areaB1 = await mkArea("b1", countryB.id, -146)
  const pointIn = (west: number) => ({ latitude: -19.5, longitude: west + 0.5 })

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
    console.log("\n  ── 3. the derived scope, applied to Meals\n")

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

    // Meals fixtures: a merchant in A with one dish at an A1 outlet and an A2
    // outlet, and a merchant in B.
    const mkMerchant = async (tag: string, countryId: string) => {
      const email = `${MARKER}-${tag}@example.test`
      const user = await prisma.merchantUser.create({ data: { externalAuthId: `${MARKER}-${tag}`, email } })
      const app = await prisma.merchantApplication.create({ data: { userId: user.id, countryId, merchantTypeId: merchantType.id, businessEmail: email } })
      return prisma.merchantAccount.create({
        data: {
          userId: user.id, merchantTypeId: merchantType.id, countryId, applicationId: app.id,
          legalBusinessName: `${MARKER} ${tag}`, businessEmail: email, businessPhone: `+9994${tag === "va" ? 1 : 2}000000`,
          ownerFirstName: "S", ownerLastName: tag, businessAddress: "1 Road", status: "ACTIVE",
        },
      })
    }
    const vA = await mkMerchant("va", countryA.id)
    const vB = await mkMerchant("vb", countryB.id)
    const mkOutlet = (merchantId: string, cityId: string, name: string, at: { latitude: number; longitude: number }) => prisma.outlet.create({
      data: { merchantId, cityId, name: `${MARKER} ${name}`, addressLine1: "1 Road", ...at, deliveryRadius: 5 },
    })
    const oA1 = await mkOutlet(vA.id, cityA1.id, "A1", pointIn(-150))
    // In city A1 by its locality, but placed by Geography in market A2: the
    // locality grants nothing (a City is never a scope).
    const oA2 = await mkOutlet(vA.id, cityA1.id, "A2", pointIn(-148))
    const oB1 = await mkOutlet(vB.id, cityB1.id, "B1", pointIn(-146))
    void cityA2
    const dishA = await prisma.menuItem.create({ data: { merchantId: vA.id, name: `${MARKER} Dish A`, basePriceMinor: 1000 } })
    const dishB = await prisma.menuItem.create({ data: { merchantId: vB.id, name: `${MARKER} Dish B`, basePriceMinor: 1000 } })
    const mA1 = await prisma.meal.create({ data: { outletId: oA1.id, menuItemId: dishA.id } })
    const mA2 = await prisma.meal.create({ data: { outletId: oA2.id, menuItemId: dishA.id } })
    const mB1 = await prisma.meal.create({ data: { outletId: oB1.id, menuItemId: dishB.id } })

    const listed = async (scope: AdminScopeContext) =>
      (await listListingsForAdmin(scope, { search: MARKER, pageSize: 100 })).items.map((i) => i.id)
    const marketIds = await listed(MARKET)
    check("MARKET lists the listing at the outlet placed in its market only", marketIds.length === 1 && marketIds[0] === mA1.id, marketIds)
    const countryIds = await listed(COUNTRY)
    check("COUNTRY lists its country's listings only",
      countryIds.includes(mA1.id) && countryIds.includes(mA2.id) && !countryIds.includes(mB1.id), countryIds)

    // Manipulated filters cannot widen the scope.
    const viaMerchant = await listListingsForAdmin(MARKET, { search: MARKER, merchantId: vA.id, outletId: oA2.id })
    check("MARKET + an outlet filter naming another market's outlet returns nothing", viaMerchant.items.length === 0)
    check("MARKET + a country filter, even its own area's country, is a 404 (never country-wide)",
      await refusal(listListingsForAdmin(MARKET, { countrySlug: countryA.slug })) === "COUNTRY_NOT_FOUND")
    check("MARKET + a country filter naming another country is a 404",
      await refusal(listListingsForAdmin(MARKET, { countrySlug: countryB.slug })) === "COUNTRY_NOT_FOUND")

    // Acting.
    check("MARKET can hide a listing in its own market",
      await refusal(applyListingControl(mA1.id, "hide", R, superAdmin.id, MARKET)) === "NO_ERROR")
    check("MARKET cannot act on a listing in another market of its country (404)",
      await refusal(applyListingControl(mA2.id, "hide", R, superAdmin.id, MARKET)) === "NOT_FOUND")
    check("MARKET cannot act in another country (404)",
      await refusal(applyListingControl(mB1.id, "hide", R, superAdmin.id, MARKET)) === "NOT_FOUND")
    check("MARKET cannot suspend the DISH (dish-wide, 403)",
      await refusal(setMenuItemStatus(dishA.id, "SUSPENDED", R, superAdmin.id, MARKET, "ACTIVE")) === "DISH_WIDE_ACTION_NEEDS_COUNTRY_SCOPE")

    check("COUNTRY can act on a single listing anywhere in its country",
      await refusal(applyListingControl(mA2.id, "suspend", R, superAdmin.id, COUNTRY)) === "NO_ERROR")
    check("…and only that listing changed", (await prisma.meal.findUniqueOrThrow({ where: { id: mA1.id } })).adminStatus === "ACTIVE")
    check("COUNTRY can act dish-wide in its country",
      await refusal(setMenuItemStatus(dishA.id, "SUSPENDED", R, superAdmin.id, COUNTRY, "ACTIVE")) === "NO_ERROR")
    check("COUNTRY cannot act on a listing outside its country (404)",
      await refusal(applyListingControl(mB1.id, "hide", R, superAdmin.id, COUNTRY)) === "NOT_FOUND")
    check("COUNTRY cannot act dish-wide outside its country (404)",
      await refusal(setMenuItemStatus(dishB.id, "SUSPENDED", R, superAdmin.id, COUNTRY, "ACTIVE")) === "NOT_FOUND")

    // Menus belong to one outlet: scoped like a listing, not by the merchant's
    // country (a MARKET admin reads only its market's outlets' menus).
    const mkMenu = (outletId: string, tag: string) => prisma.menu.create({
      data: {
        outletId, name: `${MARKER} Menu ${tag}`,
        imageOriginalKey: `${MARKER}/orig-${tag}`, imageKey: `${MARKER}/img-${tag}`,
        imageWidth: 1, imageHeight: 1, imageBlurDataUrl: "data:,",
      },
    })
    const menuA1 = await mkMenu(oA1.id, "a1")
    const menuA2 = await mkMenu(oA2.id, "a2")
    const marketMenus = (await listMenusForAdmin(MARKET, { merchantId: vA.id })).map((m) => m.id)
    check("MARKET reads its market's menus only (merchant drill-down kept inside the scope)",
      marketMenus.includes(menuA1.id) && !marketMenus.includes(menuA2.id), marketMenus)
    check("MARKET opening another market's menu is a 404",
      await refusal(getMenuForAdmin(menuA2.id, MARKET)) === "NOT_FOUND")
    const countryMenus = (await listMenusForAdmin(COUNTRY, { merchantId: vA.id })).map((m) => m.id)
    check("COUNTRY reads every menu in its country", countryMenus.includes(menuA1.id) && countryMenus.includes(menuA2.id))

    const GLOBAL = await scopeOf(superAdmin.id)
    check("the real super admin derives GLOBAL", GLOBAL.isGlobal && GLOBAL.tier === "GLOBAL")
    check("GLOBAL can act anywhere",
      await refusal(applyListingControl(mB1.id, "hide", R, superAdmin.id, GLOBAL)) === "NO_ERROR")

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
