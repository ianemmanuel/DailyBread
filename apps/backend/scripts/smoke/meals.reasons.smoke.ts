/*
 * Smoke test — the meals reason library and its governance, against the DEV
 * DATABASE: which reasons an action offers, who may write them, and for what.
 * Using a reason (hide, suspend, send back) and escalating are the Go
 * backend's (/admin/v1/catalogue) and are tested there.
 *
 * Driven over real HTTP through the REAL admin router (so every body goes
 * through the real controller mappers — bug class #1), with only identity
 * replaced. Builds throwaway countries, marketplace areas (Go-owned fixture
 * rows, geographyFixtures.ts), admins and reasons; sweeps strays first and
 * cleans up after itself.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/meals.reasons.smoke.ts
 */
import express from "express"
import type { AddressInfo } from "node:net"
import { prisma } from "@repo/db"
import { AdminPermissions, MEAL_REASON_ACTIONS, MealReasonActions as A } from "@repo/types/enums"
import type { AdminScopeContext } from "@repo/types/backend"
import adminV1Router from "@/modules/admin/routes/v1"
import { errorHandler } from "@/middleware/error"
import { createActionReason, updateActionReason } from "@/modules/admin/services/admin.actionReason.service"
import { insertMarket, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "zz-smoke-mealreasons"
const TZ     = "Pacific/Kiritimati"

let passed = 0
let failed = 0
function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) { passed++; console.log(`  ok    ${label}`) }
  else { failed++; console.error(`  FAIL  ${label}`, detail ?? "") }
}
async function code(p: Promise<unknown>): Promise<string> {
  try { await p; return "NO_ERROR" } catch (e) { return (e as { code?: string }).code ?? String(e) }
}

type Json = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any
let adminCtx: { adminUser: { id: string }; adminPermissions: string[]; adminScope: AdminScopeContext } | null = null
const app = express()
app.use(express.json())
app.use("/api/admin/v1", (req, _res, next) => { if (adminCtx) Object.assign(req, adminCtx); next() }, adminV1Router)
app.use(errorHandler)
let baseUrl = ""
async function call(method: string, path: string, body?: unknown) {
  const res = await fetch(`${baseUrl}${path}`, {
    method,
    headers: body === undefined ? {} : { "content-type": "application/json" },
    body   : body === undefined ? undefined : JSON.stringify(body),
  })
  const text = await res.text()
  let json: Json = {}
  try { json = text ? JSON.parse(text) : {} } catch { /* not JSON */ }
  return { status: res.status, json }
}
const READ = AdminPermissions.MERCHANTS_MEALS_READ
const MOD  = AdminPermissions.MERCHANTS_MEALS_MODERATE
const ENF  = AdminPermissions.MERCHANTS_MEALS_ENFORCE  // the split: sanctions need enforce
const as = (id: string, scope: AdminScopeContext, perms: string[] = [READ, MOD, ENF]) => {
  adminCtx = { adminUser: { id }, adminPermissions: perms, adminScope: scope }
}

async function sweep() {
  await prisma.adminActionReason.deleteMany({ where: { code: { startsWith: "ZZ_SMOKE_MR" } } })
  const admins = await prisma.adminUser.findMany({ where: { email: { startsWith: MARKER } }, select: { id: true } })
  const adminIds = admins.map((a) => a.id)
  await prisma.auditLog.deleteMany({ where: { entityId: { in: adminIds } } })
  await prisma.adminUser.deleteMany({ where: { id: { in: adminIds } } })
  await sweepGeography(MARKER)
  await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
}

async function main() {
  console.log("\n── meals reasons smoke ─────────────────────────────────────\n")
  await sweep()

  const [merchantOps, modPerm] = await Promise.all([
    prisma.adminRole.findUniqueOrThrow({ where: { name: "merchant_ops" } }),
    prisma.adminPermission.findUniqueOrThrow({ where: { key: MOD } }),
  ])

  const mkCountry = (tag: string, code: string, cur: string) => prisma.country.create({
    data: { name: `ZZ MR ${tag}`, code, slug: `${MARKER}-${tag}`, currency: cur, currencyCode: cur,
      phoneCode: `+9993${tag === "a" ? 1 : 2}`, timezones: [TZ], status: "ACTIVE", readyForCustomerOperations: true },
  })
  const countryA = await mkCountry("a", "ZZMA", "KES")
  const countryB = await mkCountry("b", "ZZMB", "UGX")
  const areaA1 = await insertMarket({ id: `${MARKER}-a1`, countryId: countryA.id, publicName: "ZZ MR A1", timezone: TZ, boundary: rect(-140, -139), zones: [] })
  await insertMarket({ id: `${MARKER}-b1`, countryId: countryB.id, publicName: "ZZ MR B1", timezone: TZ, boundary: rect(-138, -137), zones: [] })

  const mkAdmin = async (tag: string, scope: { scopeType: "GLOBAL" | "COUNTRY" | "MARKET"; countryId?: string; marketplaceAreaId?: string },
    opts: { moderate?: boolean; status?: "active" | "suspended" } = {}) => {
    const u = await prisma.adminUser.create({
      data: {
        email: `${MARKER}-${tag}@example.test`, firstName: `ZZ ${tag}`, lastName: "Smoke", roleId: merchantOps.id,
        status: opts.status ?? "active", isActive: (opts.status ?? "active") === "active",
      },
    })
    await prisma.adminUserScope.create({
      data: { adminUserId: u.id, scopeType: scope.scopeType, countryId: scope.countryId ?? null, marketplaceAreaId: scope.marketplaceAreaId ?? null },
    })
    if (opts.moderate !== false) {
      await prisma.adminUserPermission.create({ data: { adminUserId: u.id, permissionId: modPerm.id, grantedById: u.id } })
    }
    return u.id
  }
  const marketAdmin     = await mkAdmin("market-a1", { scopeType: "MARKET", marketplaceAreaId: areaA1.id, countryId: countryA.id })
  const countryAdminA   = await mkAdmin("country-a", { scopeType: "COUNTRY", countryId: countryA.id })
  const countryAdminB   = await mkAdmin("country-b", { scopeType: "COUNTRY", countryId: countryB.id })
  const globalAdmin     = await mkAdmin("global", { scopeType: "GLOBAL" })

  const MARKET : AdminScopeContext = { isGlobal: false, countryIds: [], marketplaceAreaIds: [areaA1.id], marketCountryId: countryA.id, tier: "MARKET" }
  const COUNTRY: AdminScopeContext = { isGlobal: false, countryIds: [countryA.id], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }
  const COUNTRY_B: AdminScopeContext = { isGlobal: false, countryIds: [countryB.id], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }
  const GLOBAL : AdminScopeContext = { isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "GLOBAL" }

  // Reasons (global unless noted).
  const mkReason = (code: string, appliesTo: string[], extra: Record<string, unknown> = {}) =>
    prisma.adminActionReason.create({
      data: { code, label: `Label ${code}`, description: `Merchant explanation for ${code}.`, appliesTo, ...extra },
    })
  const rAll      = await mkReason("ZZ_SMOKE_MR_ALL", [...MEAL_REASON_ACTIONS])
  const rHideOnly = await mkReason("ZZ_SMOKE_MR_HIDE", [A.LISTING_HIDE])
  await mkReason("ZZ_SMOKE_MR_OFF", [...MEAL_REASON_ACTIONS], { isActive: false })
  await mkReason("ZZ_SMOKE_MR_NOTEXT", [...MEAL_REASON_ACTIONS], { description: null })
  // A country A overlay of rAll's code with its own wording.
  await mkReason("ZZ_SMOKE_MR_ALL", [...MEAL_REASON_ACTIONS], { countryId: countryA.id, description: "Country A wording for this reason." })

  const server = app.listen(0)
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`
  const M = "/api/admin/v1/merchants/meals"

  try {
    // ════════════════════════════════════════════════════════════════════
    console.log("  ── 1. predefined reasons\n")

    as(marketAdmin, MARKET)
    const offered = await call("GET", `${M}/reasons?action=${A.LISTING_HIDE}`)
    const codes = ((offered.json.data?.reasons ?? []) as Json[]).map((r) => r.code)
    check("the picker offers active, applicable, explained reasons only",
      codes.includes(rAll.code) && codes.includes(rHideOnly.code)
      && !codes.includes("ZZ_SMOKE_MR_OFF") && !codes.includes("ZZ_SMOKE_MR_NOTEXT"), codes)
    check("…with the COUNTRY's wording where the country overrides a code",
      ((offered.json.data.reasons as Json[]).find((r) => r.code === rAll.code))?.merchantMessage === "Country A wording for this reason.")
    check("a MARKET admin is told: no Other, but may escalate",
      offered.json.data.canUseOther === false && offered.json.data.canEscalate === true, offered.json.data)
    const susOffered = await call("GET", `${M}/reasons?action=${A.LISTING_SUSPEND}`)
    check("a reason is offered only for the actions it applies to",
      !((susOffered.json.data.reasons as Json[]).some((r) => r.code === rHideOnly.code)))
    check("a non-global admin cannot ask about another country's reasons",
      (await call("GET", `${M}/reasons?action=${A.LISTING_HIDE}&countryId=${countryB.id}`)).status === 404)

    // ════════════════════════════════════════════════════════════════════
    console.log("\n  ── 2. reason governance\n")

    // Codes are SYSTEM-generated from the name; a label of "ZZ_SMOKE_MR_x"
    // generates code ZZ_SMOKE_MR_x, which keeps every fixture sweepable.
    // A meals author: write + every meal action's governing key (RBAC Meals C3).
    const AUTHOR = [MOD, ENF, AdminPermissions.SETTINGS_ACTION_REASONS_WRITE]
    const create = (input: Json, actor: string, scope: AdminScopeContext, perms: string[] = AUTHOR) =>
      createActionReason({ description: "Merchant explanation.", appliesTo: [A.LISTING_HIDE], ...input } as never, actor, scope, perms)

    check("a COUNTRY admin cannot create a platform-wide reason",
      await code(create({ label: "ZZ_SMOKE_MR_G1" }, countryAdminA, COUNTRY)) === "REASON_SCOPE_FORBIDDEN")
    const own = await create({ label: "ZZ_SMOKE_MR_C1", countryId: countryA.id }, countryAdminA, COUNTRY)
    check("a COUNTRY admin can create a reason for their own country, with a generated code",
      own.code === "ZZ_SMOKE_MR_C1" && own.countryId === countryA.id, own)
    check("…but not for another country",
      await code(create({ label: "ZZ_SMOKE_MR_C2", countryId: countryB.id }, countryAdminA, COUNTRY)) === "REASON_SCOPE_FORBIDDEN")
    check("a COUNTRY admin cannot edit a platform-wide reason",
      await code(updateActionReason(rAll.id, { isActive: false }, countryAdminA, COUNTRY, AUTHOR)) === "REASON_SCOPE_FORBIDDEN")
    check("a MARKET admin cannot author reasons at all",
      await code(create({ label: "ZZ_SMOKE_MR_C3", countryId: countryA.id }, marketAdmin, MARKET)) === "REASON_SCOPE_FORBIDDEN")
    check("\"OTHER\" cannot be created as a reason",
      await code(create({ code: "other", label: "x" }, globalAdmin, GLOBAL)) === "RESERVED_REASON_CODE")

    const g2 = await create({ label: "ZZ smoke MR image does not represent" }, globalAdmin, GLOBAL)
    check("a GLOBAL admin creates a platform reason; its code is generated from the name",
      g2.code === "ZZ_SMOKE_MR_IMAGE_DOES_NOT_REPRESENT" && g2.countryId === null, g2)
    const g3 = await create({ label: "ZZ smoke MR image does not represent" }, globalAdmin, GLOBAL)
    check("…and a colliding name gets the next free code, never a duplicate",
      g3.code === "ZZ_SMOKE_MR_IMAGE_DOES_NOT_REPRESENT_2", g3.code)
    check("an admin cannot choose a code for a new reason",
      await code(create({ code: "ZZ_SMOKE_MR_CHOSEN", label: "x" }, globalAdmin, GLOBAL)) === "CODE_IS_SYSTEM_GENERATED")
    check("…nor invent one for a country reason that matches no platform reason",
      await code(create({ code: "ZZ_SMOKE_MR_NOPE", label: "x", countryId: countryA.id }, countryAdminA, COUNTRY)) === "CODE_IS_SYSTEM_GENERATED")
    const version = await create({ code: rHideOnly.code, label: "Kenya wording", countryId: countryA.id }, countryAdminA, COUNTRY)
    check("a country VERSION keeps the platform reason's code", version.code === rHideOnly.code && version.countryId === countryA.id)
    check("…once per country", await code(create({ code: rHideOnly.code, label: "again", countryId: countryA.id }, countryAdminA, COUNTRY))
      === "DUPLICATE_REASON")
    const renamed = await updateActionReason(g2.id, { label: "A completely new name" }, globalAdmin, GLOBAL, AUTHOR)
    check("renaming a reason never changes its code", renamed.code === "ZZ_SMOKE_MR_IMAGE_DOES_NOT_REPRESENT" && renamed.label === "A completely new name")

    as(countryAdminA, COUNTRY, [READ, MOD, AdminPermissions.SETTINGS_ACTION_REASONS_WRITE])
    const lib = (await call("GET", `${M}/reasons/library?pageSize=50`)).json.data as Json
    const libAll  = (lib.reasons as Json[]).find((r) => r.code === rAll.code && r.countryId === null)
    const libHide = (lib.reasons as Json[]).find((r) => r.code === rHideOnly.code && r.countryId === null)
    const libOwn  = (lib.reasons as Json[]).find((r) => r.code === "ZZ_SMOKE_MR_C1")
    check("the library marks what this admin may manage (server-computed)",
      libAll?.canManage === false && libOwn?.canManage === true && lib.canCreateGlobal === false
      && lib.canCreateCountry?.id === countryA.id, { libAll, libOwn, g: lib.canCreateGlobal, c: lib.canCreateCountry })
    check("…and shows the inactive reason so it can be found again",
      (lib.reasons as Json[]).some((r) => r.code === "ZZ_SMOKE_MR_OFF" && r.isActive === false))
    check("a platform reason names the countries that replaced it, and offers no second version",
      (libHide?.countryVersions as Json[]).some((v) => v.countryName === countryA.name) && libHide?.canAddCountryVersion === false, libHide)
    const g2Row = (lib.reasons as Json[]).find((r) => r.id === g2.id)
    check("…while one without a version for this country offers to add it", g2Row?.canAddCountryVersion === true, g2Row)

    const page1 = (await call("GET", `${M}/reasons/library?page=1&pageSize=2`)).json.data as Json
    const page2 = (await call("GET", `${M}/reasons/library?page=2&pageSize=2`)).json.data as Json
    check("the library pages on the server, 2 per page here, with no row repeated",
      page1.reasons.length === 2 && page2.reasons.length >= 1 && page1.total === lib.total
      && !(page2.reasons as Json[]).some((r) => (page1.reasons as Json[]).some((q) => q.id === r.id)), { t: page1.total })
    const defaultPage = (await call("GET", `${M}/reasons/library`)).json.data as Json
    check("…10 per page by default", defaultPage.pageSize === 10 && defaultPage.reasons.length <= 10)

    const versionDetail = (await call("GET", `${M}/reasons/library/${version.id}`)).json.data as Json
    check("a country version's details name the platform reason it replaces, with its wording",
      versionDetail?.replacesPlatformId === rHideOnly.id && versionDetail.platform?.id === rHideOnly.id && versionDetail.countryName === countryA.name, versionDetail)
    as(countryAdminB, COUNTRY_B, [READ])
    check("another country's admin cannot open a country reason that is not theirs",
      (await call("GET", `${M}/reasons/library/${version.id}`)).status === 404)
    check("…but can open a platform reason", (await call("GET", `${M}/reasons/library/${rHideOnly.id}`)).status === 200)
    as(countryAdminA, COUNTRY)

    // ════════════════════════════════════════════════════════════════════
    console.log("\n  ── 3. reason domains (RBAC Meals)\n")

    as(countryAdminA, COUNTRY, [READ, MOD])
    check("a moderate-only admin may not read the reasons offered for a ban",
      (await call("GET", `${M}/reasons?action=${A.DISH_BAN}&countryId=${countryA.id}`)).status === 403)
    check("…but reads those for hiding",
      (await call("GET", `${M}/reasons?action=${A.LISTING_HIDE}&countryId=${countryA.id}`)).status === 200)

    as(countryAdminA, COUNTRY, [READ, ENF])
    check("an enforce-only admin reads the reasons for a ban",
      (await call("GET", `${M}/reasons?action=${A.DISH_BAN}&countryId=${countryA.id}`)).status === 200)
    as(countryAdminA, COUNTRY, [READ])
    check("read access alone is offered no reasons for acting",
      (await call("GET", `${M}/reasons?action=${A.LISTING_HIDE}&countryId=${countryA.id}`)).status === 403)

    const MOD_AUTHOR = [MOD, AdminPermissions.SETTINGS_ACTION_REASONS_WRITE]
    check("a review-only author cannot write a reason for a BAN",
      await code(create({ label: "ZZ_SMOKE_MR_D1", appliesTo: [A.DISH_BAN] }, globalAdmin, GLOBAL, MOD_AUTHOR)) === "REASON_ACTION_FORBIDDEN")
    check("a meals author cannot write a reason for customer suspension",
      await code(create({ label: "ZZ_SMOKE_MR_D2", appliesTo: ["customer.suspended"] }, globalAdmin, GLOBAL)) === "REASON_ACTION_FORBIDDEN")
    check("an unknown action name is refused, not stored",
      await code(create({ label: "ZZ_SMOKE_MR_D3", appliesTo: ["meal.vapourised"] }, globalAdmin, GLOBAL)) === "UNKNOWN_REASON_ACTION")
    check("…and none of those was written",
      (await prisma.adminActionReason.count({ where: { code: { in: ["ZZ_SMOKE_MR_D1", "ZZ_SMOKE_MR_D2", "ZZ_SMOKE_MR_D3"] } } })) === 0)
    const shared = await mkReason("ZZ_SMOKE_MR_SHARED", [A.LISTING_HIDE, "customer.suspended"])
    check("a reason shared with customer suspension cannot be edited by a meals-only author, and is left untouched",
      await code(updateActionReason(shared.id, { label: "Reworded" }, globalAdmin, GLOBAL, AUTHOR)) === "REASON_ACTION_FORBIDDEN"
      && (await prisma.adminActionReason.findUniqueOrThrow({ where: { id: shared.id } })).label === shared.label)
    check("…nor can a meals author widen a meal reason to customer suspension",
      await code(updateActionReason(g2.id, { appliesTo: [A.LISTING_HIDE, "customer.suspended"] }, globalAdmin, GLOBAL, AUTHOR)) === "REASON_ACTION_FORBIDDEN")
    check("a meals author holding enforce writes a ban reason",
      (await create({ label: "ZZ_SMOKE_MR_D4", appliesTo: [A.DISH_BAN] }, globalAdmin, GLOBAL)).code === "ZZ_SMOKE_MR_D4")

    as(countryAdminA, COUNTRY, [READ, MOD, AdminPermissions.SETTINGS_ACTION_REASONS_WRITE])
    const modLib = (await call("GET", `${M}/reasons/library?pageSize=50`)).json.data as Json
    check("the library offers a review-only author the review actions only",
      JSON.stringify([...(modLib.authorableActions as string[])].sort()) === JSON.stringify([A.DISH_SEND_BACK, A.GROUP_SEND_BACK, A.LISTING_HIDE].sort()),
      modLib.authorableActions)
    check("…and marks a reason it does not fully govern as not manageable",
      (modLib.reasons as Json[]).find((r) => r.id === shared.id)?.canManage === false)
    as(countryAdminA, COUNTRY)
  } finally {
    server.close()
    await sweep()
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
