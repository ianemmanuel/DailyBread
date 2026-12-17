/*
 * Smoke test — the customer's chosen markets (ConsumerMarket), against the DEV
 * DATABASE and the running Go backend.
 *
 * A market is a listed MarketplaceArea (Go ADR-0003 decision 1). Customer
 * Management records the customer's choices about it, keyed by the area id;
 * which areas are markets is Geography's (`/internal/v1/geography/markets`).
 * This replaces the City-keyed version of this smoke: the operating-city list
 * and the City boundary test it covered are gone.
 *
 *   - the listed-market gate: country open to customers, authorized, not
 *     retired. A market that fails it can neither be chosen (404
 *     MARKET_NOT_FOUND) nor offered back in "Your cities";
 *   - a City's slug is never a market slug, even on the same ground;
 *   - selecting, defaulting and the single-default rule, read back through
 *     the same address book the session serves.
 *
 * Each gate is silent when wrong, so each is asserted in both directions.
 * Needs Go on GO_INTERNAL_URL with INTERNAL_API_SECRET. Builds its own world,
 * sweeps strays first, cleans up after itself.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/customer.markets.smoke.ts
 */
import { prisma } from "@repo/db"

import { ApiError } from "@/errors/ApiError"
import { listedMarkets } from "@/modules/customer/services/customer.geography"
import { selectMarket } from "@/modules/customer/services/customer.market.service"
import { loadAddressBook } from "@/modules/customer/services/customer.address.service"
import { insertMarket, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "zz-smoke-market"
const TZ = "Pacific/Pitcairn"

let passed = 0
let failed = 0

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) {
    passed++
    console.log(`  ok   ${label}`)
  } else {
    failed++
    console.error(`  FAIL ${label}`, detail ?? "")
  }
}

async function rejects(label: string, code: string, run: () => Promise<unknown>) {
  try {
    await run()
    check(label, false, "call succeeded but should have been refused")
  } catch (err) {
    const actual = err instanceof ApiError ? err.code : `${(err as Error)?.name}: ${(err as Error)?.message}`
    check(label, actual === code, `expected ${code}, got ${actual}`)
  }
}

async function sweep() {
  await prisma.consumerAccount.deleteMany({ where: { externalAuthId: { startsWith: MARKER } } })
  await sweepGeography(MARKER)
  await prisma.city.deleteMany({ where: { slug: { startsWith: MARKER } } })
  await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
}

const listedIds = async () => new Set((await listedMarkets()).map((m) => m.id))

async function main() {
  console.log("\n── customer markets smoke ──────────────────────────────────\n")
  await sweep()

  // ── A country NOT yet open to customers, a City and areas on its ground ──
  const country = await prisma.country.create({
    data: {
      name: "ZZ Smoke Country", code: "ZZS", slug: `${MARKER}-country`, currency: "USD", phoneCode: "+999",
      timezones: [TZ], status: "ACTIVE", readyForCustomerOperations: false,
    },
  })
  /* A City over the same ground, slug deliberately unlike the area's. Before
   * the migration this is what "Your cities" keyed on. */
  const city = await prisma.city.create({
    data: {
      countryId: country.id, name: "ZZ Smoke City", slug: `${MARKER}-city`, timezone: TZ, status: "ACTIVE",
      boundary: rect(-140, -138, -30, -29),
    },
  })
  const a = await insertMarket({ id: `${MARKER}-area-a`, countryId: country.id, publicName: "ZZ Market A",
    timezone: TZ, boundary: rect(-140, -139, -30, -29), zones: [] })
  const draft = await insertMarket({ id: `${MARKER}-area-d`, countryId: country.id, publicName: "ZZ Draft",
    timezone: TZ, boundary: rect(-139, -138, -30, -29), zones: [], draft: true })
  const customer = await prisma.consumerAccount.create({
    data: { externalAuthId: `${MARKER}-auth-1`, email: `${MARKER}-one@example.test`, fullName: "ZZ Smoke One" },
  })

  try {
    // ── 1. The COUNTRY gate ──────────────────────────────────────────────
    check("a country not open to customers: its area is not a market", !(await listedIds()).has(a.id))
    await rejects("…and cannot be chosen", "MARKET_NOT_FOUND",
      () => selectMarket(customer.id, a.slug, { isDefault: false }))

    await prisma.country.update({ where: { id: country.id }, data: { readyForCustomerOperations: true } })

    const listed = (await listedMarkets()).find((m) => m.id === a.id)
    check("once it is open, the area is a listed market with its slug, public name and country",
      listed?.slug === a.slug && listed?.name === "ZZ Market A" && listed?.countryId === country.id, listed)
    check("a draft area is not a market", !(await listedIds()).has(draft.id))

    // ── 2. A City slug is never a market slug (the slice 10 regression) ──
    await rejects("the City's slug cannot be chosen as a market", "MARKET_NOT_FOUND",
      () => selectMarket(customer.id, city.slug!, { isDefault: false }))
    await rejects("a draft area cannot be chosen", "MARKET_NOT_FOUND",
      () => selectMarket(customer.id, draft.slug, { isDefault: false }))
    check("no market row was written by the refusals",
      (await prisma.consumerMarket.count({ where: { consumerAccountId: customer.id } })) === 0)

    // ── 3. Selecting by the AREA's slug ──────────────────────────────────
    const chosen = await selectMarket(customer.id, a.slug, { isDefault: false })
    check("selecting the area records it under its area id",
      (await prisma.consumerMarket.findFirst({ where: { consumerAccountId: customer.id } }))?.marketplaceAreaId === a.id)
    check("…\"Your cities\" names it by the area's slug and public name",
      chosen.markets.length === 1 && chosen.markets[0]!.marketplaceAreaId === a.id &&
      chosen.markets[0]!.slug === a.slug && chosen.markets[0]!.name === "ZZ Market A", chosen.markets)
    check("…and, as the only selection, it is where signing in lands (a market slug)",
      chosen.defaultMarketSlug === a.slug && chosen.markets[0]!.isDefault, chosen)
    check("…without being made the default by selecting",
      (await prisma.consumerMarket.findFirst({ where: { consumerAccountId: customer.id } }))?.isDefault === false)

    // ── 4. Making a default; exactly one ────────────────────────────────
    const b = await insertMarket({ id: `${MARKER}-area-b`, countryId: country.id, publicName: "ZZ Market B",
      timezone: TZ, boundary: rect(-141, -140, -30, -29), zones: [] })
    await selectMarket(customer.id, a.slug, { isDefault: true })
    const both = await selectMarket(customer.id, b.slug, { isDefault: false })
    check("an explicit default beats a more recent selection",
      both.defaultMarketSlug === a.slug && both.markets.map((m) => m.slug).join() === [a.slug, b.slug].join(), both)
    const moved = await selectMarket(customer.id, b.slug, { isDefault: true })
    check("making another market the default moves it there", moved.defaultMarketSlug === b.slug, moved)
    check("…leaving exactly one default row",
      (await prisma.consumerMarket.count({ where: { consumerAccountId: customer.id, isDefault: true } })) === 1)

    // ── 5. A market that stops being listed is dropped on read ────────────
    await prisma.$executeRaw`UPDATE "MarketplaceArea" SET "retiredAt" = now(), "updatedAt" = now() WHERE "id" = ${b.id}`
    const book = await loadAddressBook(customer.id)
    check("a retired market is not offered, even as the explicit default",
      book.markets.map((m) => m.slug).join() === a.slug, book.markets)
    check("…and signing in lands on the remaining market", book.defaultMarketSlug === a.slug, book.defaultMarketSlug)
    check("…while the customer's row is kept, not deleted (RESTRICT, no cascade)",
      (await prisma.consumerMarket.count({ where: { consumerAccountId: customer.id } })) === 2)

    // ── 6. Nothing here leaked into the real list ─────────────────────────
    const all = await listedMarkets()
    check("every listed market has a name and a slug", all.every((m) => m.name.length > 0 && m.slug.length > 0))
  } finally {
    await sweep()
    console.log("  cleaned up")
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((err) => {
    console.error(err)
    process.exitCode = 1
  })
  .finally(() => prisma.$disconnect())
