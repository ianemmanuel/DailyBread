/*
 * Smoke test — city-wide browsing, against the DEV DATABASE.
 *
 * `discoverCityOutlets` answers "what does DailyBread offer in this city?"
 * with NO delivery point. The rules it must hold, none of which a type can
 * check:
 *
 *   - it returns the SAME outlets the located feed would consider sellable,
 *     minus the distance filter — so a kitchen 40 km away is city inventory
 *     even though no address near the centre could order from it;
 *   - an outlet Geography does not let take orders at its own point (its
 *     zone takes no orders) is excluded, because nobody may buy from it from
 *     any address at all;
 *   - distance, ETA and platformDelivers come back NULL, never invented;
 *   - an unknown, unauthorized or not-customer-ready market is `null`, so the
 *     route can 404 exactly as that market's pages do.
 *
 * Since geography slice 10 the market is Geography's MarketplaceArea and every
 * answer about it comes from the Go backend, which must be running. Its rows
 * are fixtures (geographyFixtures.ts).
 *
 * Builds its own throwaway geography, merchant and outlets, then cleans up and
 * sweeps strays from an aborted earlier run first.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/customer.cityBrowse.smoke.ts
 */
import { prisma } from "@repo/db"

import { handleDiscoverCityOutlets } from "@/modules/customer/controllers/customer.discovery.controller"
import {
  discoverCityOutlets,
  discoverOutlets,
} from "@/modules/customer/services/customer.discovery.service"
import { insertMarket, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "zz-smoke-browse"

/* A square in the empty Pacific. The two zones split it down the middle: the
 * west half takes orders, the east half does not. */
const WEST = { latitude: -29.5, longitude: -159.75 }
const EAST = { latitude: -29.5, longitude: -159.25 }

const MARKET_SLUG = `${MARKER}-area`

let passed = 0
let failed = 0

function check(label: string, condition: boolean, detail?: unknown) {
  if (condition) { passed++; console.log(`  ok   ${label}`) }
  else { failed++; console.error(`  FAIL ${label}`, detail ?? "") }
}

/*
 * The fixture builds its own merchant in the market's country: market browsing
 * selects candidates by the merchant's country (geography slice 10), so a
 * borrowed merchant from another country could never appear. Everything here —
 * the market, its zones, the merchant, the outlets and their meals — is
 * marker-named and removed afterwards.
 */
async function sweep() {
  /* The merchant cascades its profile, outlets → meals and menu items. */
  await prisma.merchantAccount.deleteMany({ where: { businessEmail: { startsWith: MARKER } } })
  await prisma.merchantApplication.deleteMany({ where: { businessEmail: { startsWith: MARKER } } })
  await prisma.merchantUser.deleteMany({ where: { email: { startsWith: MARKER } } })
  await prisma.meal.deleteMany({ where: { outlet: { name: { startsWith: MARKER } } } })
  await prisma.outlet.deleteMany({ where: { name: { startsWith: MARKER } } })
  await prisma.menuItem.deleteMany({ where: { name: { startsWith: MARKER } } })
  /* After the menu items, which cascade their MenuItemCuisine links —
   * Cuisine is onDelete: Restrict, so an ordering mistake here fails loudly
   * rather than leaving a stray. */
  await prisma.cuisine.deleteMany({ where: { slug: { startsWith: MARKER } } })
  await sweepGeography(MARKER)
  await prisma.city.deleteMany({ where: { slug: { startsWith: MARKER } } })
  await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
}

async function main() {
  console.log("\n── city browse smoke ───────────────────────────────────────\n")
  await sweep()

  const country = await prisma.country.create({
    data: {
      name: "ZZ Browse Country", code: "ZZB", slug: `${MARKER}-country`,
      currency: "KES", phoneCode: "+9993", timezones: ["Pacific/Pitcairn"],
      status: "ACTIVE", readyForCustomerOperations: true,
    },
  })

  /* Outlet.cityId is still a required column; the City decides nothing any
   * more (no boundary). */
  const city = await prisma.city.create({
    data: {
      countryId: country.id, name: "ZZ Browse City", slug: `${MARKER}-city`,
      timezone: "Pacific/Pitcairn", status: "ACTIVE",
      latitude: WEST.latitude, longitude: WEST.longitude,
    },
  })

  /* Geography's market (Go-owned fixture rows): west zone takes orders, east
   * zone does not. */
  const market = await insertMarket({
    id: MARKET_SLUG, countryId: country.id, publicName: "ZZ Browse", timezone: "Pacific/Pitcairn",
    boundary: rect(-160, -159, -30, -29),
    zones: [
      { publicName: "ZZ West", boundary: rect(-160, -159.5, -30, -29) },
      { publicName: "ZZ East", boundary: rect(-159.5, -159, -30, -29), ordering: false, platformDelivery: false, merchantDelivery: false, pickup: false, mealPlans: false },
    ],
  })

  /* A merchant VISIBLE to customers — the outlet rules under test all sit
   * downstream of that. */
  const merchantType = await prisma.merchantType.findFirst({ where: { status: "ACTIVE" }, select: { id: true } })
  if (!merchantType) {
    console.error("  SKIPPED — needs an active merchant type")
    await sweep()
    await prisma.$disconnect()
    return
  }
  const email = `${MARKER}-merchant@example.test`
  const merchantUser = await prisma.merchantUser.create({ data: { externalAuthId: `${MARKER}-merchant`, email } })
  const application = await prisma.merchantApplication.create({
    data: { userId: merchantUser.id, countryId: country.id, merchantTypeId: merchantType.id, businessEmail: email },
  })
  const merchant = await prisma.merchantAccount.create({
    data: {
      userId: merchantUser.id, merchantTypeId: merchantType.id, countryId: country.id, applicationId: application.id,
      legalBusinessName: `${MARKER} Kitchen`, businessEmail: email, businessPhone: "+99930000000",
      ownerFirstName: "Smoke", ownerLastName: "Browse", businessAddress: "1 Test Road", status: "ACTIVE",
      merchantProfile: { create: { displayName: `${MARKER} Kitchen`, isPublished: true, reviewStatus: "AUTO_APPROVED" } },
    },
    select: { id: true },
  })

  /*
   * A cuisine tagged on the DISH and deliberately not on the merchant's profile.
   * That is the arrangement the facet used to miss entirely: the card printed
   * the cuisine, `?cuisineId=` matched it, and no chip was ever offered.
   */
  const cuisine = await prisma.cuisine.create({
    data: {
      code: `${MARKER}-code`, slug: `${MARKER}-cuisine`,
      name: `${MARKER} Cuisine`, status: "ACTIVE",
    },
  })

  const menuItem = await prisma.menuItem.create({
    data: {
      merchantId: merchant.id, name: `${MARKER} Dish`, basePriceMinor: 50000,
      isArchived: false, adminStatus: "ACTIVE", reviewStatus: "AUTO_APPROVED",
      cuisines: { create: { cuisineId: cuisine.id } },
    },
  })

  /** An outlet that can sell, with one dish, so sellableOutletWhere passes. */
  async function makeOutlet(
    name: string, at: typeof WEST, radiusKm: number,
    deliveryFeeMinor: number | null = null,
  ) {
    const outlet = await prisma.outlet.create({
      data: {
        merchantId: merchant.id, cityId: city.id,
        name, addressLine1: "1 Test Road",
        latitude: at.latitude, longitude: at.longitude,
        deliveryRadius: radiusKm, deliveryFeeMinor,
        adminStatus: "ACTIVE", clearanceStatus: "CLEARED", reviewStatus: "AUTO_APPROVED",
      },
    })
    await prisma.meal.create({
      data: { outletId: outlet.id, menuItemId: menuItem.id, isAvailable: true },
    })
    return outlet
  }

  /* Near: a tiny radius, so a point across the city is OUTSIDE it.
   * Far:  sits in the zone that takes no orders, so it may not trade at all. */
  /*
   * A SECOND dish in the same cuisine, sold by ONE of the two outlets. It is
   * what makes the facet's count meaningful: counting join rows would score
   * this cuisine 3 (two dishes here, one there) where the honest answer — the
   * number of outlets a chip would return — is 2.
   */
  const secondDish = await prisma.menuItem.create({
    data: {
      merchantId: merchant.id, name: `${MARKER} Second Dish`, basePriceMinor: 60000,
      isArchived: false, adminStatus: "ACTIVE", reviewStatus: "AUTO_APPROVED",
      cuisines: { create: { cuisineId: cuisine.id } },
    },
  })

  const near = await makeOutlet(`${MARKER} Near`, WEST, 1, 0)
  await prisma.meal.create({
    data: { outletId: near.id, menuItemId: secondDish.id, isAvailable: true },
  })
  const paid = await makeOutlet(`${MARKER} Paid`, WEST, 1, 30000)
  const dormant = await makeOutlet(`${MARKER} Dormant`, EAST, 30)

  /**
   * Drive the real Express handler with a minimal req/res/next.
   *
   * Deliberately NOT a copy of the mapper: a copy would pass while the real
   * one dropped the field, which is exactly the failure being tested for.
   */
  async function runController(
    query: Record<string, string>,
  ): Promise<{ outlets: Array<{ outletId: string }> } | null> {
    let body: unknown = null
    let error: unknown = null

    const req = { params: { citySlug: MARKET_SLUG }, query } as never
    const res = {
      status() { return this },
      json(payload: { data?: unknown }) { body = payload?.data ?? null; return this },
    } as never

    await handleDiscoverCityOutlets(req, res, ((err: unknown) => { error = err }) as never)
    if (error) throw error
    return body as { outlets: Array<{ outletId: string }> } | null
  }

  try {
    // ── 1. City inventory ────────────────────────────────────────────────
    const browse = await discoverCityOutlets(MARKET_SLUG, {})
    const ids = (browse?.outlets ?? []).map((o) => o.outletId)

    check("a market resolves by slug, as Geography names it",
      browse?.city.slug === market.slug && browse?.city.id === market.id && browse?.city.name === "ZZ Browse", browse?.city)
    check("an outlet in a zone taking orders is market inventory", ids.includes(near.id))
    check(
      "an outlet in a zone that may not trade is NOT — nobody could buy from it",
      !ids.includes(dormant.id),
      ids,
    )
    check("the total counts what is listed", browse?.total === ids.length)

    // ── 2. Nothing point-derived is invented ─────────────────────────────
    const card = browse?.outlets[0]
    check("distance is null without a point", card?.distanceMeters === null, card?.distanceMeters)
    check("ETA is null without a point", card?.eta === null, card?.eta)
    check(
      "platformDelivers is null — without a point there is no delivery answer",
      card?.platformDelivers === null,
      card?.platformDelivers,
    )
    check("but real fields still arrive", typeof card?.displayName === "string" && card.displayName.length > 0)
    /*
     * ── The facet must cover the same ground as the FILTER ───────────────
     *
     * A cuisine reaches an outlet through the merchant's profile OR through a
     * dish it sells, and the card and `?cuisineId=` both honour the pair. The
     * facet counted profile links alone, so this fixture — dish-tagged, not
     * profile-tagged — produced a card reading "<cuisine>" above a filter bar
     * with no chip to click.
     */
    const facet = browse?.availableCuisines.find((c) => c.id === cuisine.id)
    check("a DISH-tagged cuisine appears in the facet", !!facet, browse?.availableCuisines)
    check(
      "…counted once per OUTLET, not per dish",
      /* Two outlets carry it; one of them carries it twice over. A count of 3
       * would mean the facet is counting dishes, which is not what a chip
       * returns. */
      facet?.count === ids.length && facet?.count === 2,
      facet?.count,
    )
    check(
      "…and the card shows it too, so the two cannot disagree",
      card?.cuisines.some((c) => c.id === cuisine.id) === true,
      card?.cuisines,
    )

    const byCuisine = await discoverCityOutlets(MARKET_SLUG, { cuisineIds: [cuisine.id] })
    check(
      "…and clicking the chip actually returns that outlet",
      (byCuisine?.outlets ?? []).some((o) => o.outletId === near.id),
      byCuisine?.outlets.map((o) => o.displayName),
    )

    // ── 3. City inventory is WIDER than deliverable inventory ────────────
    /* The point sits in the ordering zone but far outside the near outlet's
     * 1 km radius, so the located feed finds nothing — while the city plainly
     * has something. That gap is the whole reason this read exists. */
    const located = await discoverOutlets({ latitude: -29.9, longitude: -159.6 }, {}, null)
    check(
      "Geography allows ordering at that point",
      located.serviceability.isEligible,
      located.serviceability.status,
    )
    check(
      "…yet finds nothing, because the outlet cannot reach it",
      located.outlets.length === 0,
      located.outlets.map((o) => o.displayName),
    )
    check(
      "…while city browsing still shows it — inventory is not deliverability",
      (browse?.outlets.length ?? 0) > 0,
    )

    // ── 4. Filters that need a point are refused entry, not faked ────────
    const openOnly = await discoverCityOutlets(MARKET_SLUG, { openNow: true })
    check(
      "an open-now filter still applies — it needs a clock, not a point",
      Array.isArray(openOnly?.outlets),
    )

    /*
     * `freeDelivery` IS answerable without a point — it is the outlet's own
     * configured fee, not a function of where anybody is standing. Explicitly
     * ZERO, never null: null means the outlet has not set a fee, which is not
     * a promise that delivery is free.
     */
    const free = await discoverCityOutlets(MARKET_SLUG, { freeDelivery: true })
    const freeIds = (free?.outlets ?? []).map((o) => o.outletId)
    check("a free-delivery filter keeps the zero-fee outlet", freeIds.includes(near.id), freeIds)
    check("…and drops the one that charges", !freeIds.includes(paid.id), freeIds)

    /*
     * ── The CONTROLLER's mapper, not just the service ────────────────────
     *
     * Recurring bug class #1: the controller maps req.query field by field and
     * the mapper is untyped, so a new filter can be added to the service,
     * typecheck cleanly, and never reach it — the request simply behaves as
     * though the customer had not set it. The only way to catch that is to put
     * a real query object through the real handler, which is what this does.
     */
    const routed = await runController({ freeDelivery: "true" })
    const routedIds = (routed?.outlets ?? []).map((o: { outletId: string }) => o.outletId)
    check(
      "the controller ROUTES freeDelivery through to the service",
      routedIds.includes(near.id) && !routedIds.includes(paid.id),
      routedIds,
    )

    const unfiltered = await runController({})
    check(
      "…and without it, both outlets come back — so the filter did the work",
      (unfiltered?.outlets ?? []).length > (routed?.outlets ?? []).length,
    )

    // ── 5. The same market gate as the market pages (Geography's) ───────
    check("an unknown slug is null", (await discoverCityOutlets("zz-no-such-city", {})) === null)

    await prisma.$executeRaw`UPDATE "MarketplaceArea" SET "authorizedAt" = NULL, "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ${market.id}`
    check(
      "an area not authorized is null — not a market",
      (await discoverCityOutlets(MARKET_SLUG, {})) === null,
    )

    await prisma.$executeRaw`UPDATE "MarketplaceArea" SET "authorizedAt" = now(), "updatedAt" = CURRENT_TIMESTAMP WHERE "id" = ${market.id}`
    await prisma.country.update({
      where: { id: country.id }, data: { readyForCustomerOperations: false },
    })
    check(
      "a country not open to customers is null",
      (await discoverCityOutlets(MARKET_SLUG, {})) === null,
    )
  } finally {
    await sweep()
    console.log("  cleaned up")
  }

  console.log(`\n  ${passed} passed, ${failed} failed\n`)
  if (failed > 0) process.exitCode = 1
}

main()
  .catch((err) => { console.error(err); process.exitCode = 1 })
  .finally(() => prisma.$disconnect())
