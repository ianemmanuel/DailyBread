/*
 * Merchant outlet reads and writes, through the REAL merchant router.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/merchant.outlets.smoke.ts
 *
 * Two regressions this pins:
 *
 *   1. Another merchant's outlet answers EXACTLY like an outlet that does not
 *      exist — same status, same code, same message — on every outlet route.
 *      It used to be a 403 "Unauthorized", which made outlet ids probeable
 *      (principle 6) and, in the dashboard, read as an auth failure.
 *   2. The serialized merchant outlet response carries no zone capability
 *      `level` and no `operationalStatus` anywhere — only the zone's PUBLIC
 *      name and what the merchant can do there.
 *
 * Creates its own country / city / zone / two merchants under MARKER and
 * deletes them, sweeping strays from an aborted run first.
 */
import express from "express"
import type { AddressInfo } from "node:net"
import { prisma } from "@repo/db"
import merchantRoutes from "@/modules/merchant/routes"
import { errorHandler } from "@/middleware/error"
import { drainAuditQueue } from "@/services/audit"

const MARKER = "zz-smoke-merchant-outlets"
const TZ = "Pacific/Kiritimati"
const POINT = { latitude: -19.5, longitude: -149.75 }
const square = (w: number, e: number) => ({
  type: "Polygon", coordinates: [[[w, -20], [e, -20], [e, -19], [w, -19], [w, -20]]],
})

let passed = 0
let failed = 0
function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) { passed++; console.log(`  ok    ${label}`) }
  else { failed++; console.error(`  FAIL  ${label}`, detail ?? "") }
}

type Json = Record<string, any> // eslint-disable-line @typescript-eslint/no-explicit-any

let merchantCtx: { userId: string } | null = null
const app = express()
app.use(express.json())
app.use("/api/merchant", (req, _res, next) => {
  if (merchantCtx) {
    (req as unknown as Json).merchant = {
      user: { id: merchantCtx.userId, email: "", isActive: true, isBanned: false, banReason: null, bannedAt: null },
      application: null, account: null, state: "ACTIVE",
    }
  }
  next()
}, merchantRoutes)
app.use(errorHandler)

let baseUrl = ""
async function call(method: string, path: string, body?: unknown): Promise<{ status: number; json: Json }> {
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
const asMerchant = (userId: string) => { merchantCtx = { userId } }

async function sweep() {
  const merchants = await prisma.merchantAccount.findMany({ where: { businessEmail: { startsWith: MARKER } }, select: { id: true } })
  await prisma.merchantAccount.deleteMany({ where: { id: { in: merchants.map((v) => v.id) } } })
  await prisma.merchantApplication.deleteMany({ where: { businessEmail: { startsWith: MARKER } } })
  await prisma.merchantUser.deleteMany({ where: { email: { startsWith: MARKER } } })
  await prisma.zone.deleteMany({ where: { city: { slug: { startsWith: MARKER } } } })
  await prisma.city.deleteMany({ where: { slug: { startsWith: MARKER } } })
  await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
}

async function makeMerchant(tag: string, countryId: string, merchantTypeId: string) {
  const email = `${MARKER}-${tag}@example.test`
  const user = await prisma.merchantUser.create({ data: { externalAuthId: `${MARKER}-${tag}`, email } })
  const application = await prisma.merchantApplication.create({ data: { userId: user.id, countryId, merchantTypeId, businessEmail: email } })
  const account = await prisma.merchantAccount.create({
    data: {
      userId: user.id, merchantTypeId, countryId, applicationId: application.id,
      legalBusinessName: `${MARKER} ${tag}`, businessEmail: email, businessPhone: `+998${tag === "a" ? "1" : "2"}000000`,
      ownerFirstName: "Smoke", ownerLastName: tag.toUpperCase(), businessAddress: "1 Test Road", status: "ACTIVE",
    },
  })
  return { userId: user.id, id: account.id }
}

/** Every key anywhere in a JSON value, at any depth. */
function allKeys(value: unknown, out = new Set<string>()): Set<string> {
  if (Array.isArray(value)) value.forEach((v) => allKeys(v, out))
  else if (value && typeof value === "object") {
    for (const [k, v] of Object.entries(value)) { out.add(k); allKeys(v, out) }
  }
  return out
}

async function main() {
  console.log("\n── merchant outlets smoke ────────────────────────────────────\n")
  await sweep()

  const merchantType = await prisma.merchantType.findFirst({ where: { status: "ACTIVE" }, select: { id: true } })
  if (!merchantType) { console.error("  SKIPPED — needs an active merchant type"); return }

  const country = await prisma.country.create({
    data: {
      name: "ZZ Outlets", code: "ZZVO", slug: `${MARKER}-c`, currency: "KES", currencyCode: "KES",
      phoneCode: "+99983", timezones: [TZ], status: "ACTIVE",
    },
  })
  const city = await prisma.city.create({
    data: {
      countryId: country.id, name: "ZZ Outlets City", slug: `${MARKER}-city`, timezone: TZ, status: "ACTIVE",
      boundary: square(-150, -149), boundingBox: { north: -19, south: -20, east: -149, west: -150 },
      latitude: POINT.latitude, longitude: POINT.longitude,
    },
  })
  const zone = await prisma.zone.create({
    data: {
      cityId: city.id, name: "ZZ-OPS-INTERNAL-CODENAME", publicName: "ZZ Riverside",
      boundaries: square(-150, -149), level: "FULL_OPERATIONS", status: "ACTIVE",
    },
  })

  const merchantA = await makeMerchant("a", country.id, merchantType.id)
  const merchantB = await makeMerchant("b", country.id, merchantType.id)
  const outlet = await prisma.outlet.create({
    data: {
      merchantId: merchantA.id, cityId: city.id, zoneId: zone.id, name: `${MARKER} Kitchen`, addressLine1: "1 Test Road",
      latitude: POINT.latitude, longitude: POINT.longitude, deliveryRadius: 5,
      adminStatus: "ACTIVE", clearanceStatus: "CLEARED", reviewStatus: "AUTO_APPROVED",
    },
  })

  const server = app.listen(0)
  baseUrl = `http://127.0.0.1:${(server.address() as AddressInfo).port}`

  try {
    const O = "/api/merchant/v1/outlets"
    const NOPE = "00000000-0000-4000-8000-000000000000"

    // ── 1. the owner's read, serialized ──
    console.log("  ── 1. the merchant's outlet response\n")
    asMerchant(merchantA.userId)
    const own = await call("GET", `${O}/${outlet.id}`)
    check("the owner reads their outlet", own.status === 200 && own.json.data?.id === outlet.id, own.json)
    const body = own.json.data as Json
    const keys = allKeys(body)
    check("no `level` key anywhere in the serialized response", !keys.has("level"), [...keys])
    check("…no `operationalStatus` anywhere", !keys.has("operationalStatus"))
    check("…and no capability-ladder value anywhere", !/FULL_OPERATIONS|PLATFORM_DELIVERY|REGISTRATION_ONLY|"MARKETPLACE"/.test(JSON.stringify(body)))
    check("…nor the operational zone name", !JSON.stringify(body).includes("ZZ-OPS-INTERNAL-CODENAME"))
    check("the outlet's zone is { id, public name }",
      JSON.stringify(body.zone) === JSON.stringify({ id: zone.id, name: "ZZ Riverside" }), body.zone)
    const goZone = body.goLiveStatus?.zone as Json
    check("go-live zone keeps the public information the page needs",
      Object.keys(goZone ?? {}).sort().join(",") === "capabilities,id,isOperational,name,onDemandAllowed"
        && goZone.name === "ZZ Riverside" && goZone.isOperational === true, goZone)
    check("…with what the merchant can do there, in their words",
      JSON.stringify(goZone?.capabilities) === JSON.stringify({ orders: true, weDeliver: true, selfDeliver: false, mealPlans: true }),
      goZone?.capabilities)

    // ── 2. another merchant's outlet is indistinguishable from none ──
    console.log("\n  ── 2. another merchant's outlet = a missing outlet\n")
    asMerchant(merchantB.userId)
    const routes: Array<[string, string, unknown?]> = [
      ["GET",   ""],
      ["PATCH", "", { name: "Hijacked" }],
      ["POST",  "/deactivate"],
      ["POST",  "/reactivate"],
      ["POST",  "/close-temporarily", { reopenAt: new Date(Date.now() + 86_400_000).toISOString() }],
      ["POST",  "/reopen"],
      ["POST",  "/set-primary"],
      ["PUT",   "/operating-hours", { hours: [] }],
      ["GET",   "/documents/status"],
      ["POST",  "/documents/presign", { documentTypeId: NOPE, fileName: "x.pdf", fileType: "application/pdf" }],
      ["GET",   "/inspections"],
    ]
    for (const [method, suffix, payload] of routes) {
      const foreign = await call(method, `${O}/${outlet.id}${suffix}`, payload ?? (method === "GET" ? undefined : {}))
      const missing = await call(method, `${O}/${NOPE}${suffix}`, payload ?? (method === "GET" ? undefined : {}))
      check(`${method} ${suffix || "/:id"} → another merchant's outlet answers exactly like a missing one (404)`,
        foreign.status === 404 && foreign.json.code === "NOT_FOUND"
          && foreign.status === missing.status && foreign.json.code === missing.json.code && foreign.json.message === missing.json.message,
        { foreign: [foreign.status, foreign.json.code, foreign.json.message], missing: [missing.status, missing.json.code, missing.json.message] })
    }

    // Ownership is still enforced — nothing the foreign calls did landed.
    const after = await prisma.outlet.findUniqueOrThrow({ where: { id: outlet.id } })
    check("…and none of those calls changed the outlet",
      after.name === outlet.name && after.merchantDisabledAt === null && after.temporarilyClosedUntil === null, after)
    asMerchant(merchantA.userId)
    check("the owner can still read it", (await call("GET", `${O}/${outlet.id}`)).status === 200)

    // ── 3. a submitted storage key must be one presigned for this owner ──
    console.log("\n  ── 3. outlet document storage keys are owner-checked\n")
    const permit = await prisma.documentTypeConfig.create({
      data: { name: "ZZ Permit", code: `${MARKER}-permit`, scope: "OUTLET", countryId: country.id, requiresExpiry: false },
    })
    const presigned = await call("POST", `${O}/${outlet.id}/documents/presign`, { documentTypeId: permit.id, fileName: "p.pdf", mimeType: "application/pdf" })
    const ownKey = presigned.json.data?.storageKey as string | undefined
    check("presign returns a key under merchants/<owner>/documents/", typeof ownKey === "string" && ownKey.startsWith(`merchants/${merchantA.userId}/documents/`), presigned.json)
    const submit = (storageKey: string) => call("POST", `${O}/${outlet.id}/documents/upsert`, { documentTypeId: permit.id, storageKey, mimeType: "application/pdf" })
    const foreignKeys: Array<[string, string]> = [
      ["another merchant's document", `merchants/${merchantB.userId}/documents/outlet-${outlet.id}-${permit.id}/x.pdf`],
      ["a payout proof", `payout-docs/bank-account/${merchantA.id}/x.pdf`],
      ["another document type's folder", `merchants/${merchantA.userId}/documents/outlet-${outlet.id}-${NOPE}/x.pdf`],
    ]
    for (const [label, key] of foreignKeys) {
      const res = await submit(key)
      check(`${label} → 403 FORBIDDEN, nothing stored`, res.status === 403 && res.json.code === "FORBIDDEN", [res.status, res.json.code])
    }
    const traversal = await submit(`merchants/${merchantA.userId}/documents/../${merchantB.userId}/x.pdf`)
    check("a traversal key → 400 INVALID_STORAGE_KEY", traversal.status === 400 && traversal.json.code === "INVALID_STORAGE_KEY", [traversal.status, traversal.json.code])
    check("…and no document row was written by the refused calls",
      (await prisma.outletDocument.count({ where: { outletId: outlet.id } })) === 0)
    const accepted = ownKey ? await submit(ownKey) : { status: 0, json: {} }
    check("the presigned key itself is accepted (201)", accepted.status === 201, [accepted.status, accepted.json.code])

    // ── 4. temporary closure is derived from its reopen time ──
    console.log("\n  ── 4. temporary closure ends by the clock\n")
    const closed = await call("POST", `${O}/${outlet.id}/close-temporarily`, { reopenAt: new Date(Date.now() + 3_600_000).toISOString() })
    check("closing for an hour is accepted", closed.status === 200, [closed.status, closed.json.code])
    const whileClosed = (await call("GET", `${O}/${outlet.id}`)).json.data as Json
    check("…the outlet reads as temporarily closed, with TEMPORARILY_CLOSED as a go-live blocker",
      whileClosed?.isTemporarilyClosed === true && (whileClosed?.goLiveStatus?.blockers ?? []).includes("TEMPORARILY_CLOSED"),
      { isTemporarilyClosed: whileClosed?.isTemporarilyClosed, blockers: whileClosed?.goLiveStatus?.blockers })
    // Simulate the clock passing the reopen time — no job runs in between.
    await prisma.outlet.update({ where: { id: outlet.id }, data: { temporarilyClosedUntil: new Date(Date.now() - 60_000) } })
    const afterTime = (await call("GET", `${O}/${outlet.id}`)).json.data as Json
    check("once the time passes it reads as open, with no blocker and nothing having run",
      afterTime?.isTemporarilyClosed === false && !(afterTime?.goLiveStatus?.blockers ?? []).includes("TEMPORARILY_CLOSED"),
      { isTemporarilyClosed: afterTime?.isTemporarilyClosed, blockers: afterTime?.goLiveStatus?.blockers })
    const reopenOpen = await call("POST", `${O}/${outlet.id}/reopen`)
    check("…so an early reopen is refused as NOT_TEMPORARILY_CLOSED", reopenOpen.status === 400 && reopenOpen.json.code === "NOT_TEMPORARILY_CLOSED", [reopenOpen.status, reopenOpen.json.code])

    // Manual close and manual early reopen, and what a closure must never touch.
    await prisma.outletOperatingHours.create({ data: { outletId: outlet.id, dayOfWeek: "MONDAY", openTime: "08:00", closeTime: "20:00" } })
    const lifecycleBefore = await prisma.outlet.findUniqueOrThrow({
      where : { id: outlet.id },
      select: { adminStatus: true, reviewStatus: true, clearanceStatus: true, merchantDisabledAt: true, deletedAt: true, operatingHours: { select: { dayOfWeek: true, openTime: true, closeTime: true } } },
    })
    const closedAgain = await call("POST", `${O}/${outlet.id}/close-temporarily`, { reopenAt: new Date(Date.now() + 7_200_000).toISOString() })
    const duringClosure = await prisma.outlet.findUniqueOrThrow({
      where : { id: outlet.id },
      select: { adminStatus: true, reviewStatus: true, clearanceStatus: true, merchantDisabledAt: true, deletedAt: true, operatingHours: { select: { dayOfWeek: true, openTime: true, closeTime: true } } },
    })
    check("a temporary closure changes no lifecycle field and no operating hours",
      closedAgain.status === 200 && JSON.stringify(duringClosure) === JSON.stringify(lifecycleBefore), { before: lifecycleBefore, during: duringClosure })
    const reopenedEarly = await call("POST", `${O}/${outlet.id}/reopen`)
    const afterEarly = (await call("GET", `${O}/${outlet.id}`)).json.data as Json
    check("the merchant can reopen early: 200, reads open, closure time cleared",
      reopenedEarly.status === 200 && afterEarly?.isTemporarilyClosed === false && afterEarly?.temporarilyClosedUntil === null,
      [reopenedEarly.status, afterEarly?.isTemporarilyClosed, afterEarly?.temporarilyClosedUntil])
    const tooLong = await call("POST", `${O}/${outlet.id}/close-temporarily`, { reopenAt: new Date(Date.now() + 30 * 86_400_000).toISOString() })
    check("a closure longer than the limit is refused (deactivate instead): CLOSURE_TOO_LONG", tooLong.status === 400 && tooLong.json.code === "CLOSURE_TOO_LONG", [tooLong.status, tooLong.json.code])
  } finally {
    server.close()
    await drainAuditQueue()
    await sweep()
    console.log("\n  cleaned up")
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main().catch((err) => { console.error(err); process.exitCode = 1 }).finally(() => prisma.$disconnect())
