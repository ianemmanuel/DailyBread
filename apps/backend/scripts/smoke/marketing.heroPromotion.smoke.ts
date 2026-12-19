/*
 * Smoke test — marketing hero promotions, against the DEV DATABASE and the
 * running Go backend (Geography's listed markets, `GO_INTERNAL_URL`).
 *
 * Exercises every Prisma query the module makes: the list (and its filters),
 * the read, create, update, publish, archive, the MARKET -> COUNTRY -> GLOBAL
 * resolver, and the placement picker's market list. Asserts on the REASON a
 * call failed, not merely that it did — a test that passes because an
 * unrelated error leaked proves nothing.
 *
 * A MARKET promotion names a Geography MarketplaceArea (Go ADR-0003 §15). The
 * markets here are Go-owned areas built with raw SQL (geographyFixtures.ts),
 * with uuid-shaped ids so the customer controller's uuid check is exercised
 * too. Admin rule (geography slice 13): GLOBAL any market, COUNTRY its own
 * country's, MARKET exactly its own area.
 *
 * Cleans up after itself, and sweeps strays from an aborted earlier run before
 * it starts. Image processing is NOT exercised here: it needs the public
 * bucket, which is provisioned by hand. `lib/images/transform.test.ts` covers
 * the pipeline itself.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/marketing.heroPromotion.smoke.ts
 */
import type { Request, Response } from "express"
import { prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { handleGetHeroPromotion as handleCustomerHero } from "@/modules/customer/controllers/customer.marketing.controller"
import { handleListPromotableMarkets } from "@/modules/marketing/controllers/heroPromotion.controller"
import {
  archiveHeroPromotion,
  createHeroPromotion,
  getHeroPromotion,
  listHeroPromotions,
  listPromotableMarkets,
  publishHeroPromotion,
  resolveHeroPromotionFor,
  updateHeroPromotion,
} from "@/modules/marketing/services/heroPromotion.service"
import { insertMarket, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "[smoke] hero promotion"
/** Slug prefix of the throwaway countries and City this script creates. */
const FIXTURE = "zz-smoke-hero"
/** Id prefix of the throwaway markets: uuid-shaped, so `UUID_RE` accepts them. */
const AREA = "5eed0000-0000-4000-8000-0000000000"
const TZ = "Pacific/Pitcairn"

const GLOBAL_SCOPE: AdminScopeContext = {
  isGlobal: true,
  countryIds: [],
  marketplaceAreaIds: [], marketCountryId: null,
  tier: "GLOBAL",
}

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

/** Asserts the call failed for the REASON we expect, by error code. */
async function expectFailure(label: string, code: string, run: () => Promise<unknown>) {
  try {
    await run()
    check(`${label} — should have been refused`, false)
  } catch (err) {
    const actual = err instanceof ApiError ? err.code : `${(err as Error)?.name}`
    check(`${label} (${code})`, actual === code, `got ${actual}: ${(err as Error)?.message}`)
  }
}

/** Runs an Express handler with a fake request; returns what it sent. */
async function callHandler(
  handler: (req: Request, res: Response, next: (err?: unknown) => void) => unknown,
  req: Partial<Request> & Record<string, unknown>,
): Promise<{ status: number; body: any; error: unknown }> {
  const out = { status: 0, body: undefined as any, error: undefined as unknown }
  const res = {
    status(code: number) { out.status = code; return this },
    json(body: unknown) { out.body = body; return this },
  } as unknown as Response
  await handler(req as Request, res, (err) => { out.error = err })
  return out
}

/** Promotions first: they reference the fixture markets and countries. */
async function deleteFixtures() {
  const promotions = await prisma.heroPromotion.deleteMany({
    where: { headline: { startsWith: MARKER } },
  })
  await sweepGeography(AREA)
  const cities = await prisma.city.deleteMany({ where: { name: { startsWith: `${FIXTURE} ` } } })
  const countries = await prisma.country.deleteMany({ where: { slug: { startsWith: FIXTURE } } })
  return promotions.count + cities.count + countries.count
}

async function sweep() {
  const count = await deleteFixtures()
  if (count) console.log(`  swept ${count} stray row(s) from an earlier run`)
}

async function main() {
  console.log("marketing / hero promotions — smoke\n")
  await sweep()

  /* Every mutation writes an AuditLog row whose adminUserId is a real FK, so
   * the smoke test has to act as a real admin rather than a made-up id. */
  const admin = await prisma.adminUser.findFirst({ select: { id: true } })
  if (!admin) {
    console.error("Need at least one AdminUser in the dev DB. Aborting.")
    process.exitCode = 1
    return
  }
  const ACTOR = admin.id

  /* Own fixtures, like every other smoke script. Two customer-ready
   * countries; the first holds two listed markets (A, B) and a draft (D), the
   * second one listed market (C). A City in the first country, whose slug
   * must never be accepted as a market. */
  const country = await prisma.country.create({
    data: {
      name: "ZZ Hero Country", code: "ZZH", slug: `${FIXTURE}-country`,
      currency: "KES", phoneCode: "+9994", timezones: [TZ], status: "ACTIVE",
      readyForCustomerOperations: true,
    },
    select: { id: true, slug: true },
  })
  const otherCountry = await prisma.country.create({
    data: {
      name: "ZZ Hero Other Country", code: "ZZI", slug: `${FIXTURE}-other-country`,
      currency: "KES", phoneCode: "+9995", timezones: [TZ], status: "ACTIVE",
      readyForCustomerOperations: true,
    },
    select: { id: true, slug: true },
  })
  const city = await prisma.city.create({
    data: {
      countryId: country.id, name: `${FIXTURE} Hero City`, status: "ACTIVE",
    },
    select: { id: true },
  })
  const marketA = await insertMarket({ id: `${AREA}a1`, countryId: country.id, publicName: "ZZ Hero Alpha",
    timezone: TZ, boundary: rect(-161, -160.5, -51, -50.5), zones: [] })
  const marketB = await insertMarket({ id: `${AREA}b2`, countryId: country.id, publicName: "ZZ Hero Beta",
    timezone: TZ, boundary: rect(-160.4, -160, -51, -50.5), zones: [] })
  const marketC = await insertMarket({ id: `${AREA}c3`, countryId: otherCountry.id, publicName: "ZZ Hero Gamma",
    timezone: TZ, boundary: rect(-159.9, -159.5, -51, -50.5), zones: [] })
  const draftD = await insertMarket({ id: `${AREA}d4`, countryId: country.id, publicName: "ZZ Hero Draft",
    timezone: TZ, boundary: rect(-159.4, -159, -51, -50.5), zones: [], draft: true })

  /* A market admin of area Alpha: no country in countryIds, its area's
   * country only as a label. */
  const marketTier: AdminScopeContext = {
    isGlobal: false,
    countryIds: [],
    marketplaceAreaIds: [marketA.id],
    marketCountryId: country.id,
    tier: "MARKET",
  }
  void city
  const countryTier: AdminScopeContext = {
    isGlobal: false,
    countryIds: [country.id],
    marketplaceAreaIds: [], marketCountryId: null,
    tier: "COUNTRY",
  }
  const ownCountry = { slug: country.slug }

  const created: string[] = []

  try {
    /* ── create ─────────────────────────────────────────────────────────── */
    const globalPromo = await createHeroPromotion(
      { scope: "GLOBAL", headline: `${MARKER} global`, ctaHref: "/discover" },
      ACTOR,
      GLOBAL_SCOPE,
    )
    created.push(globalPromo.id)
    check("creates a global promotion as DRAFT", globalPromo.status === "DRAFT")
    check("a new promotion has no image", globalPromo.image === null)
    check("a global promotion names no market", globalPromo.market === null)

    const countryPromo = await createHeroPromotion(
      { scope: "COUNTRY", countryRef: country.slug, headline: `${MARKER} country` },
      ACTOR,
      GLOBAL_SCOPE,
    )
    created.push(countryPromo.id)
    check("resolves a country by slug", countryPromo.countryId === country.id)

    const marketPromo = await createHeroPromotion(
      { scope: "MARKET", marketRef: marketA.slug, headline: `${MARKER} market` },
      ACTOR,
      GLOBAL_SCOPE,
    )
    created.push(marketPromo.id)
    check("a market promotion stores the market's id", marketPromo.marketplaceAreaId === marketA.id)
    check("a market promotion carries its country too", marketPromo.countryId === country.id)
    check(
      "the market is named by Geography (id, slug, public name)",
      JSON.stringify(marketPromo.market) ===
        JSON.stringify({ id: marketA.id, name: "ZZ Hero Alpha", slug: marketA.slug }),
      marketPromo.market,
    )
    check("the scope is MARKET", marketPromo.scope === "MARKET")

    const byId = await createHeroPromotion(
      { scope: "MARKET", marketRef: marketB.id, headline: `${MARKER} market b` },
      ACTOR,
      GLOBAL_SCOPE,
    )
    created.push(byId.id)
    check("a market can be named by its id", byId.marketplaceAreaId === marketB.id)

    /* ── shape, reference and window rules ──────────────────────────────── */
    await expectFailure("market promotion with no market", "MISSING_FIELDS", () =>
      createHeroPromotion({ scope: "MARKET", headline: `${MARKER} bad` }, ACTOR, GLOBAL_SCOPE),
    )
    await expectFailure("an unknown market", "MARKET_NOT_FOUND", () =>
      createHeroPromotion(
        { scope: "MARKET", marketRef: `${FIXTURE}-nowhere`, headline: `${MARKER} bad` },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("a City's id is not a market", "MARKET_NOT_FOUND", () =>
      createHeroPromotion(
        { scope: "MARKET", marketRef: city.id, headline: `${MARKER} bad` },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("a draft area is not a market", "MARKET_NOT_FOUND", () =>
      createHeroPromotion(
        { scope: "MARKET", marketRef: draftD.slug, headline: `${MARKER} bad` },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("global promotion naming a country", "INVALID_SCOPE", () =>
      createHeroPromotion(
        { scope: "GLOBAL", countryRef: country.slug, headline: `${MARKER} bad` },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("global promotion naming a market", "INVALID_SCOPE", () =>
      createHeroPromotion(
        { scope: "GLOBAL", marketRef: marketA.slug, headline: `${MARKER} bad` },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    /* The country IS stored on a market row, but it is derived from the
     * market — so sending one is refused rather than ignored. */
    await expectFailure("market promotion naming a country", "INVALID_SCOPE", () =>
      createHeroPromotion(
        {
          scope: "MARKET",
          marketRef: marketA.slug,
          countryRef: country.slug,
          headline: `${MARKER} bad`,
        },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("country promotion naming a market", "INVALID_SCOPE", () =>
      createHeroPromotion(
        {
          scope: "COUNTRY",
          countryRef: country.slug,
          marketRef: marketA.slug,
          headline: `${MARKER} bad`,
        },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    await expectFailure("run window that ends before it starts", "INVALID_WINDOW", () =>
      createHeroPromotion(
        {
          scope: "GLOBAL",
          headline: `${MARKER} bad`,
          startsAt: new Date("2026-06-01"),
          endsAt: new Date("2026-01-01"),
        },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    check(
      "no refused write left a row",
      (await prisma.heroPromotion.count({ where: { headline: `${MARKER} bad` } })) === 0,
    )

    /* ── publish requires an image ──────────────────────────────────────── */
    await expectFailure("publishing with no image", "IMAGE_REQUIRED", () =>
      publishHeroPromotion(globalPromo.id, {}, ACTOR, GLOBAL_SCOPE),
    )

    /* Give them images directly — the processing path needs the public bucket,
     * which is provisioned by hand. */
    await prisma.heroPromotion.updateMany({
      where: { id: { in: created } },
      data: {
        imageKey: "marketing/hero/smoke.webp",
        imageWidth: 1600,
        imageHeight: 1600,
      },
    })

    /* ── update ─────────────────────────────────────────────────────────── */
    const renamed = await updateHeroPromotion(
      globalPromo.id,
      { headline: `${MARKER} global renamed` },
      ACTOR,
      GLOBAL_SCOPE,
    )
    check("updates copy", renamed.headline.endsWith("renamed"))
    check("an untouched promotion stays STANDARD", renamed.priorityTier === "STANDARD")

    const moved = await updateHeroPromotion(
      byId.id,
      { scope: "MARKET", marketRef: marketA.slug },
      ACTOR,
      GLOBAL_SCOPE,
    )
    check("moving a promotion to another market re-resolves it", moved.marketplaceAreaId === marketA.id)
    await updateHeroPromotion(byId.id, { scope: "MARKET", marketRef: marketB.slug }, ACTOR, GLOBAL_SCOPE)

    /* ── scope enforcement ──────────────────────────────────────────────── */
    await expectFailure("market admin writing a GLOBAL promotion", "MARKETING_SCOPE_FORBIDDEN", () =>
      createHeroPromotion({ scope: "GLOBAL", headline: `${MARKER} bad` }, ACTOR, marketTier),
    )
    /* Never country-wide: its own area's country does not resolve for it. */
    await expectFailure(
      "market admin writing a COUNTRY-wide promotion, even in its area's country",
      "COUNTRY_NOT_FOUND",
      () =>
        createHeroPromotion(
          { scope: "COUNTRY", countryRef: ownCountry.slug, headline: `${MARKER} bad` },
          ACTOR,
          marketTier,
        ),
    )
    await expectFailure(
      "market admin placing a promotion in a sibling market of its country",
      "MARKET_NOT_FOUND",
      () =>
        createHeroPromotion(
          { scope: "MARKET", marketRef: marketB.slug, headline: `${MARKER} bad` },
          ACTOR,
          marketTier,
        ),
    )
    const marketAdminPromo = await createHeroPromotion(
      { scope: "MARKET", marketRef: marketA.slug, headline: `${MARKER} market admin` },
      ACTOR,
      marketTier,
    )
    created.push(marketAdminPromo.id)
    check("a market admin may place a promotion in its own market", marketAdminPromo.canManage &&
      marketAdminPromo.marketplaceAreaId === marketA.id)
    const marketEdited = await updateHeroPromotion(marketPromo.id, { subheadline: "edited by the market admin" }, ACTOR, marketTier)
    check("a market admin may edit its own market's promotion", marketEdited.subheadline === "edited by the market admin")
    await expectFailure("market admin editing a sibling market's promotion", "MARKETING_SCOPE_FORBIDDEN", () =>
      updateHeroPromotion(byId.id, { headline: `${MARKER} hijack` }, ACTOR, marketTier),
    )
    await expectFailure("market admin editing a country promotion", "MARKETING_SCOPE_FORBIDDEN", () =>
      updateHeroPromotion(countryPromo.id, { headline: `${MARKER} hijack` }, ACTOR, marketTier),
    )
    await expectFailure("market admin moving its promotion to a sibling market", "MARKET_NOT_FOUND", () =>
      updateHeroPromotion(marketAdminPromo.id, { scope: "MARKET", marketRef: marketB.slug }, ACTOR, marketTier),
    )

    const countryAdminPromo = await createHeroPromotion(
      { scope: "MARKET", marketRef: marketB.slug, headline: `${MARKER} country admin market` },
      ACTOR,
      countryTier,
    )
    created.push(countryAdminPromo.id)
    check("a country admin may place a market promotion in their country", countryAdminPromo.canManage)
    await expectFailure(
      "a country admin naming another country's market",
      "MARKET_NOT_FOUND",
      () =>
        createHeroPromotion(
          { scope: "MARKET", marketRef: marketC.slug, headline: `${MARKER} bad` },
          ACTOR,
          countryTier,
        ),
    )
    const edited = await updateHeroPromotion(
      marketPromo.id,
      { subheadline: "edited by the country admin" },
      ACTOR,
      countryTier,
    )
    check("a country admin may edit their country's market promotion", edited.subheadline !== null)

    /* READING IS OPEN across every scope — a marketing admin anywhere may look
     * at what any market is running. What they may not do is WRITE it, and
     * `canManage` is how the ERP knows which is which. */
    const foreignScope: AdminScopeContext = {
      isGlobal: false,
      countryIds: [otherCountry.id],
      marketplaceAreaIds: [], marketCountryId: null,
      tier: "COUNTRY",
    }
    const foreignRead = await getHeroPromotion(marketPromo.id, foreignScope)
    check("an out-of-scope admin can READ any promotion", foreignRead.id === marketPromo.id)
    check("...but is told they cannot manage it", foreignRead.canManage === false)
    check("...and the read names the market", foreignRead.market?.name === "ZZ Hero Alpha")

    const ownRead = await getHeroPromotion(marketPromo.id, GLOBAL_SCOPE)
    check("a global admin is told they CAN manage it", ownRead.canManage === true)

    /* The write is still refused — and with 403 rather than a pretend 404,
     * because the row's existence is not a secret. */
    await expectFailure(
      "an out-of-scope admin still cannot edit it",
      "MARKETING_SCOPE_FORBIDDEN",
      () => updateHeroPromotion(marketPromo.id, { headline: `${MARKER} hijack` }, ACTOR, foreignScope),
    )
    await expectFailure(
      "an out-of-scope admin still cannot archive it",
      "MARKETING_SCOPE_FORBIDDEN",
      () => archiveHeroPromotion(marketPromo.id, ACTOR, foreignScope),
    )

    /* ── the placement picker's markets ─────────────────────────────────── */
    const picker = await listPromotableMarkets(country.slug, GLOBAL_SCOPE)
    check(
      "the picker lists the country's listed markets by name, never a draft or another country's",
      JSON.stringify(picker.markets) ===
        JSON.stringify([
          { id: marketA.id, name: "ZZ Hero Alpha", slug: marketA.slug },
          { id: marketB.id, name: "ZZ Hero Beta", slug: marketB.slug },
        ]),
      picker.markets,
    )
    const countryPicker = await listPromotableMarkets(country.slug, countryTier)
    check("a country admin gets their own country's markets", countryPicker.markets.length === 2)
    await expectFailure("a country admin asking for another country's markets", "COUNTRY_NOT_FOUND", () =>
      listPromotableMarkets(otherCountry.slug, countryTier),
    )
    const marketPicker = await listPromotableMarkets(country.slug, marketTier)
    check("a market admin's picker lists its own market only",
      JSON.stringify(marketPicker.markets) === JSON.stringify([{ id: marketA.id, name: "ZZ Hero Alpha", slug: marketA.slug }]),
      marketPicker.markets)
    await expectFailure("a market admin asking for another country's markets", "COUNTRY_NOT_FOUND", () =>
      listPromotableMarkets(otherCountry.slug, marketTier),
    )
    const viaController = await callHandler(handleListPromotableMarkets, {
      query: { countryRef: country.slug },
      adminUser: { id: ACTOR },
      adminScope: GLOBAL_SCOPE,
    } as never)
    check(
      "the picker route maps ?countryRef= through its controller",
      viaController.status === 200 && viaController.body?.data?.markets?.length === 2,
      viaController.error ?? viaController.body,
    )

    /* ── list ───────────────────────────────────────────────────────────── */
    const listed = await listHeroPromotions(
      { page: 1, pageSize: 100, status: "DRAFT" },
      GLOBAL_SCOPE,
    )
    check(
      "lists the drafts it created",
      created.every((id) => listed.items.some((item) => item.id === id)),
    )
    check(
      "every listed market promotion carries its market's name",
      listed.items
        .filter((item) => created.includes(item.id) && item.scope === "MARKET")
        .every((item) => typeof item.market?.name === "string"),
    )

    const marketScoped = await listHeroPromotions({ page: 1, pageSize: 100 }, marketTier)
    check(
      "a market admin sees every promotion",
      created.every((id) => marketScoped.items.some((item) => item.id === id)),
    )
    check(
      "...and is told it may manage exactly its own market's",
      marketScoped.items.filter((item) => created.includes(item.id))
        .every((item) => item.canManage === (item.scope === "MARKET" && item.marketplaceAreaId === marketA.id)),
    )
    const countryScoped = await listHeroPromotions({ page: 1, pageSize: 100 }, countryTier)
    check(
      "...while each row tells a country admin whether THEY may manage it",
      countryScoped.items.some((item) => item.canManage) &&
        countryScoped.items.some((item) => !item.canManage),
    )

    const byMarket = await listHeroPromotions(
      { page: 1, pageSize: 100, marketRef: marketA.slug },
      GLOBAL_SCOPE,
    )
    check(
      "the market filter shows only that market's promotions",
      byMarket.items.length > 0 && byMarket.items.every((item) => item.marketplaceAreaId === marketA.id),
    )
    await expectFailure("filtering by an unknown market", "MARKET_NOT_FOUND", () =>
      listHeroPromotions({ page: 1, pageSize: 100, marketRef: `${FIXTURE}-nowhere` }, GLOBAL_SCOPE),
    )

    /* ── priority tiers and the campaign window ─────────────────────────── */
    await expectFailure(
      "a FEATURED promotion with no end date",
      "CAMPAIGN_NEEDS_END_DATE",
      () =>
        createHeroPromotion(
          { scope: "GLOBAL", headline: `${MARKER} bad`, priorityTier: "FEATURED" },
          ACTOR,
          GLOBAL_SCOPE,
        ),
    )
    await expectFailure(
      "a TAKEOVER promotion with no end date",
      "CAMPAIGN_NEEDS_END_DATE",
      () =>
        createHeroPromotion(
          { scope: "GLOBAL", headline: `${MARKER} bad`, priorityTier: "TAKEOVER" },
          ACTOR,
          GLOBAL_SCOPE,
        ),
    )
    await expectFailure("an end date that has already passed", "WINDOW_ELAPSED", () =>
      createHeroPromotion(
        {
          scope: "GLOBAL",
          headline: `${MARKER} bad`,
          priorityTier: "FEATURED",
          endsAt: new Date("2020-01-01"),
        },
        ACTOR,
        GLOBAL_SCOPE,
      ),
    )
    /* Promoting an existing STANDARD draft to a campaign is the same rule —
     * the tier can change after creation, and that is when the end date
     * starts being required. */
    await expectFailure(
      "raising a promotion to FEATURED without giving it an end date",
      "CAMPAIGN_NEEDS_END_DATE",
      () => updateHeroPromotion(globalPromo.id, { priorityTier: "FEATURED" }, ACTOR, GLOBAL_SCOPE),
    )

    const endsAt = new Date(Date.now() + 7 * 24 * 60 * 60 * 1000)
    /* Deliberately aimed at the MARKET'S OWN country. Getting that wrong makes
     * the campaign inapplicable in the market and the ranking assertion below
     * vacuous. */
    const campaign = await createHeroPromotion(
      {
        scope: "COUNTRY",
        countryRef: ownCountry.slug,
        headline: `${MARKER} national campaign`,
        priorityTier: "FEATURED",
        endsAt,
      },
      ACTOR,
      GLOBAL_SCOPE,
    )
    created.push(campaign.id)
    /* Created after the bulk image assignment above, so it needs its own —
     * publish refuses a promotion with no image, deliberately. */
    await prisma.heroPromotion.update({
      where: { id: campaign.id },
      data: { imageKey: "marketing/hero/smoke.webp", imageWidth: 1600, imageHeight: 1600 },
    })
    check("a FEATURED campaign with an end date is accepted", campaign.priorityTier === "FEATURED")
    check("the tier maps to its stored number", campaign.priority === 100)

    /* ── publish and resolve ────────────────────────────────────────────── */
    await publishHeroPromotion(globalPromo.id, {}, ACTOR, GLOBAL_SCOPE)
    await publishHeroPromotion(countryPromo.id, {}, ACTOR, GLOBAL_SCOPE)
    await publishHeroPromotion(marketPromo.id, {}, ACTOR, GLOBAL_SCOPE)

    const inMarket = await resolveHeroPromotionFor({
      marketplaceAreaId: marketA.id,
      countryId: country.id,
    })
    check(
      "a visitor in the market gets the market promotion",
      inMarket?.headline === marketPromo.headline,
    )

    /* THE CASE THE TIERS EXIST FOR. Under specificity-first ranking a national
     * campaign could never reach a market that had any promotion of its own. */
    await publishHeroPromotion(campaign.id, {}, ACTOR, GLOBAL_SCOPE)
    const duringCampaign = await resolveHeroPromotionFor({
      marketplaceAreaId: marketA.id,
      countryId: country.id,
    })
    check(
      "a FEATURED country campaign reaches a market that has its own promotion",
      duringCampaign?.headline === campaign.headline,
    )

    /* And withdrawing it hands the market straight back to its own promotion. */
    await archiveHeroPromotion(campaign.id, ACTOR, GLOBAL_SCOPE)
    const afterCampaign = await resolveHeroPromotionFor({
      marketplaceAreaId: marketA.id,
      countryId: country.id,
    })
    check(
      "once the campaign ends, the market promotion wins again",
      afterCampaign?.headline === marketPromo.headline,
    )

    /* Market B's own promotions are still drafts, so a visitor there falls
     * through to the country: market A's promotion never appears in B. */
    const inOtherMarket = await resolveHeroPromotionFor({
      marketplaceAreaId: marketB.id,
      countryId: country.id,
    })
    check(
      "a promotion for another market does not appear (the country's does)",
      inOtherMarket?.headline === countryPromo.headline,
      inOtherMarket?.headline,
    )

    const inCountry = await resolveHeroPromotionFor({ marketplaceAreaId: null, countryId: country.id })
    check(
      "elsewhere in the country, the country promotion",
      inCountry?.headline === countryPromo.headline,
    )

    /* Compared by HEADLINE, because the public payload carries no id — and
     * against `renamed`, not `globalPromo`, whose captured headline went stale
     * the moment the update above changed it. */
    const unknown = await resolveHeroPromotionFor({ marketplaceAreaId: null, countryId: null })
    /* The public payload is an allowlist, not the admin record. Asserted by
     * KEY SET so that a column added to the table later fails here rather than
     * being published to anonymous visitors unnoticed. */
    check(
      "the public payload exposes only the fields the hero renders",
      unknown !== null &&
        JSON.stringify(Object.keys(unknown).sort()) ===
          JSON.stringify(
            ["ctaHref", "ctaLabel", "eyebrow", "headline", "image", "subheadline"],
          ),
      unknown ? Object.keys(unknown).sort() : unknown,
    )
    check(
      "an unknown location gets the global default",
      unknown?.headline === renamed.headline,
    )

    const elsewhere = await resolveHeroPromotionFor({
      marketplaceAreaId: marketC.id,
      countryId: otherCountry.id,
    })
    check(
      "a market in another country never sees this market's promotion",
      elsewhere?.headline === renamed.headline,
    )

    /* Through the storefront's controller: the market page sends its market
     * id as `marketplaceAreaId`; the old `cityId` parameter means nothing. */
    const viaStorefront = await callHandler(handleCustomerHero, {
      query: { marketplaceAreaId: marketA.id, countryId: country.id },
    })
    check(
      "the storefront route resolves the market promotion from ?marketplaceAreaId=",
      viaStorefront.body?.data?.promotion?.headline === marketPromo.headline,
      viaStorefront.error ?? viaStorefront.body,
    )
    const oldParam = await callHandler(handleCustomerHero, {
      query: { cityId: marketA.id },
    })
    check(
      "the retired ?cityId= parameter matches no market",
      oldParam.body?.data?.promotion?.headline === renamed.headline,
      oldParam.body?.data?.promotion?.headline,
    )

    /* A run window that has not opened yet must not resolve. */
    await prisma.heroPromotion.update({
      where: { id: marketPromo.id },
      data: { startsAt: new Date(Date.now() + 86_400_000) },
    })
    const beforeWindow = await resolveHeroPromotionFor({
      marketplaceAreaId: marketA.id,
      countryId: country.id,
    })
    check(
      "a promotion whose window has not opened does not show",
      beforeWindow?.headline !== marketPromo.headline,
    )

    /* ── archive ────────────────────────────────────────────────────────── */
    const archived = await archiveHeroPromotion(countryPromo.id, ACTOR, GLOBAL_SCOPE)
    check("archives rather than deletes", archived.status === "ARCHIVED")
    check(
      "the archived row is still there",
      (await prisma.heroPromotion.count({ where: { id: countryPromo.id } })) === 1,
    )
    const afterArchive = await resolveHeroPromotionFor({ marketplaceAreaId: null, countryId: country.id })
    check(
      "an archived promotion stops resolving",
      afterArchive?.headline !== countryPromo.headline,
    )
  } finally {
    const count = await deleteFixtures()
    const left = await prisma.$queryRaw<{ n: bigint }[]>`SELECT count(*) AS n FROM "MarketplaceArea" WHERE "id" LIKE ${AREA + "%"}`
    console.log(`\n  cleaned up ${count} row(s); markets left: ${Number(left[0]!.n)}`)
    await prisma.$disconnect()
  }

  console.log(`\n${failed === 0 ? "PASS" : "FAIL"} — ${passed} passed, ${failed} failed`)
  if (failed > 0) process.exitCode = 1
}

void main()
