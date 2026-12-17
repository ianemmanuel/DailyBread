/*
 * Smoke test — the saved delivery address contract, against the DEV DATABASE.
 *
 * This pass made the address book the durable delivery-destination model, and
 * every rule it now rests on is one a type cannot catch:
 *
 *   - a pin is REQUIRED, and both halves of it together;
 *   - the MARKET and COUNTRY are Geography's answer for that pin (geography
 *     slice 10: the Go backend, which must be running), never taken from the
 *     request — the typed city is print copy and nothing more;
 *   - a supplied country that contradicts the pin is REFUSED, not corrected;
 *   - one customer may keep addresses in several cities and several countries,
 *     and ConsumerAccount.countryId restricts none of them;
 *   - a SELECTED address is authoritative: it beats any coordinates sent
 *     alongside it, and an address that cannot be used is an ERROR rather than
 *     a quiet fall back to a different location;
 *   - defaults are PER MARKET: each market holding addresses has exactly one
 *     default address, and changing one market's never touches another's;
 *   - "your cities" (ConsumerMarket) records chosen MARKETS — listed
 *     MarketplaceAreas, by area id and slug, never a City — and the default
 *     market is only ever set on request; selecting one never implies it;
 *   - the default (durable preference) and the currently selected address
 *     (per-device) are separate things;
 *   - a country that is not readyForCustomerOperations: COUNTRY_NOT_OPEN, and
 *     no new address saved there;
 *   - customer-facing serviceability copies Geography's answer: a zone named by
 *     its publicName only when active, and a restriction as the generic
 *     LOCATION_RESTRICTED (decision 16) with nothing of its category or reason.
 *
 * Every square here is a MarketplaceArea (the address's `serviceability` and
 * its `market`); the areas, zones and restriction are Go-owned fixture rows
 * (geographyFixtures.ts). Each square also has a City with a DIFFERENT slug:
 * Cities play no part in the customer's markets any more, and the checks
 * prove it (a City slug is not a market; a pin outside every City still
 * joins its market).
 *
 * Builds its own throwaway geography and customers rather than leaning on seed
 * data. Cleans up after itself, and sweeps strays from an aborted earlier run
 * before it starts.
 *
 *   pnpm dlx tsx --env-file=.env scripts/smoke/customer.address.smoke.ts
 */
import { prisma } from "@repo/db"

import { ApiError } from "@/errors/ApiError"
import {
  createAddress,
  deleteAddress,
  listAddresses,
  setDefaultAddress,
  updateAddress,
} from "@/modules/customer/services/customer.address.service"
import { resolveDiscoveryLocation } from "@/modules/customer/services/customer.discovery.service"
import { loadAddressBook } from "@/modules/customer/services/customer.address.service"
import { selectMarket } from "@/modules/customer/services/customer.market.service"
import { handleSelectMarket } from "@/modules/customer/controllers/customer.account.controller"
import { insertMarket, insertOrderingRestriction, rect, sweepGeography } from "./geographyFixtures"

const MARKER = "zz-smoke-address"

/* Three squares in the empty Pacific, far apart and far from any real city, so
 * a point inside one can only ever resolve to the city built for it. */
function square(west: number, south: number) {
  return {
    boundary: {
      type       : "Polygon",
      coordinates: [[
        [west, south],
        [west + 1, south],
        [west + 1, south + 1],
        [west, south + 1],
        [west, south],
      ]],
    },
    box   : { north: south + 1, south, east: west + 1, west },
    inside: { latitude: south + 0.5, longitude: west + 0.5 },
  }
}

const CITY_A = square(-150, -30) // country 1
const CITY_B = square(-148, -30) // country 1, a second market
const CITY_C = square(-146, -30) // country 2

/*
 * A market where Geography refuses orders on both halves, for two different
 * reasons:
 *
 *   west half  → a restriction blocks ordering → LOCATION_RESTRICTED
 *   east half  → a zone not yet activated      → DESTINATION_NOT_OPEN
 *
 * Both are Case B: geography we know, operations we cannot currently offer.
 * The city's stored centroid sits in the west half — a map viewport, never a
 * delivery point.
 */
const CITY_D = square(-144, -30)
const CITY_D_CENTROID = { latitude: -29.5, longitude: -143.75 } // west half, restricted
const CITY_D_PAUSED   = { latitude: -29.5, longitude: -143.25 } // east half, draft zone
const AREA = (tag: string) => `${MARKER}-area-${tag}`
const RESTRICTION_REASON = "ZZ-INTERNAL-RESTRICTION-REASON"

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

/** Assert on the REASON a call failed, never merely that it did — an unrelated
 *  error leaking through would otherwise pass as proof of the rule. */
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
  const addresses = await prisma.consumerAddress.deleteMany({
    where: { consumer: { email: { startsWith: MARKER } } },
  })
  const accounts = await prisma.consumerAccount.deleteMany({ where: { email: { startsWith: MARKER } } })
  await sweepGeography(MARKER)
  const cities = await prisma.city.deleteMany({ where: { slug: { startsWith: MARKER } } })
  const countries = await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
  if (addresses.count || accounts.count || cities.count || countries.count) {
    console.log(
      `  swept ${countries.count} country / ${cities.count} city / ` +
      `${accounts.count} customer / ${addresses.count} address row(s) from an earlier run`,
    )
  }
}

async function main() {
  console.log("\n── customer address smoke ──────────────────────────────────\n")
  await sweep()

  // ── Geography ───────────────────────────────────────────────────────────
  const countryOne = await prisma.country.create({
    data: {
      name: "ZZ Address Country One", code: "ZZ1", slug: `${MARKER}-country-one`,
      currency: "USD", phoneCode: "+9991", timezones: ["Pacific/Pitcairn"],
      status: "ACTIVE", readyForCustomerOperations: true,
    },
  })
  const countryTwo = await prisma.country.create({
    data: {
      name: "ZZ Address Country Two", code: "ZZ2", slug: `${MARKER}-country-two`,
      currency: "USD", phoneCode: "+9992", timezones: ["Pacific/Pitcairn"],
      status: "ACTIVE", readyForCustomerOperations: true,
    },
  })

  const cityA = await prisma.city.create({
    data: {
      countryId: countryOne.id, name: "ZZ Address City A", slug: `${MARKER}-city-a`,
      timezone: "Pacific/Pitcairn", status: "ACTIVE",
      boundary: CITY_A.boundary, boundingBox: CITY_A.box,
    },
  })
  const cityB = await prisma.city.create({
    data: {
      countryId: countryOne.id, name: "ZZ Address City B", slug: `${MARKER}-city-b`,
      timezone: "Pacific/Pitcairn", status: "ACTIVE",
      boundary: CITY_B.boundary, boundingBox: CITY_B.box,
    },
  })
  const cityC = await prisma.city.create({
    data: {
      countryId: countryTwo.id, name: "ZZ Address City C", slug: `${MARKER}-city-c`,
      timezone: "Pacific/Pitcairn", status: "ACTIVE",
      boundary: CITY_C.boundary, boundingBox: CITY_C.box,
    },
  })

  const cityD = await prisma.city.create({
    data: {
      countryId: countryOne.id, name: "ZZ Address City D", slug: `${MARKER}-city-d`,
      timezone: "Pacific/Pitcairn", status: "ACTIVE",
      boundary: CITY_D.boundary, boundingBox: CITY_D.box,
      /* The stored centroid, deliberately in the half no zone covers. */
      latitude: CITY_D_CENTROID.latitude, longitude: CITY_D_CENTROID.longitude,
    },
  })

  /* Geography (Go-owned fixture rows): one market per city square. A has one
   * active zone; B and C have none (inside an area, in no zone: restrictions
   * only, decision 5); D is restricted in the west and has a DRAFT zone in the
   * east. Zone ids and names differ from public names on purpose: an assertion
   * that reads the right one must not be able to pass by accident. */
  const sq = (c: typeof CITY_A) => c.boundary as ReturnType<typeof rect>
  await insertMarket({ id: AREA("a"), countryId: countryOne.id, publicName: "ZZ Market A", timezone: "Pacific/Pitcairn",
    boundary: sq(CITY_A), zones: [{ publicName: "ZZ City A Central", boundary: sq(CITY_A) }] })
  await insertMarket({ id: AREA("b"), countryId: countryOne.id, publicName: "ZZ Market B", timezone: "Pacific/Pitcairn",
    boundary: sq(CITY_B), zones: [] })
  await insertMarket({ id: AREA("c"), countryId: countryTwo.id, publicName: "ZZ Market C", timezone: "Pacific/Pitcairn",
    boundary: sq(CITY_C), zones: [] })
  await insertMarket({ id: AREA("d"), countryId: countryOne.id, publicName: "ZZ Market D", timezone: "Pacific/Pitcairn",
    boundary: sq(CITY_D), zones: [{ publicName: "ZZ City D East", boundary: rect(-143.5, -143, -30, -29), active: false }] })
  await insertOrderingRestriction(`${MARKER}-restriction-d`, countryOne.id, rect(-144, -143.5, -30, -29))

  const customer = await prisma.consumerAccount.create({
    data: { externalAuthId: `${MARKER}-auth-1`, email: `${MARKER}-one@example.test`, fullName: "ZZ Smoke One" },
  })
  const stranger = await prisma.consumerAccount.create({
    data: { externalAuthId: `${MARKER}-auth-2`, email: `${MARKER}-two@example.test`, fullName: "ZZ Smoke Two" },
  })

  try {
    // ── 1. A pin is required, and required as a PAIR ──────────────────────
    await rejects(
      "an address with no pin is refused — it is not a delivery destination",
      "LOCATION_REQUIRED",
      () => createAddress(customer.id, {
        addressLine1: "1 Nowhere Road", city: "Somewhere",
      } as never),
    )

    await rejects(
      "half a pin is refused",
      "INCOMPLETE_LOCATION",
      () => createAddress(customer.id, {
        addressLine1: "1 Nowhere Road", city: "Somewhere",
        latitude: CITY_A.inside.latitude,
      } as never),
    )

    /* CASE C — outside every market. Refused, and nothing is written:
     * there is no Country row to point at, so the row could not even be typed
     * honestly, and persistence of points outside our geography waits for the
     * account work. */
    const beforeOutside = await prisma.consumerAddress.count()
    await rejects(
      "a pin outside every market is refused",
      "OUTSIDE_COVERAGE",
      () => createAddress(customer.id, {
        addressLine1: "1 Ocean Road", city: "Atlantis",
        latitude: 0, longitude: 0,
      } as never),
    )
    check(
      "and nothing was persisted for it",
      (await prisma.consumerAddress.count()) === beforeOutside,
    )

    // ── 2. The PIN decides the geography, not the typed city ──────────────
    const home = await createAddress(customer.id, {
      label: "Home", addressLine1: "1 City A Street",
      /* Deliberately a lie. It must survive as print copy and decide nothing. */
      city: "Atlantis",
      latitude: CITY_A.inside.latitude, longitude: CITY_A.inside.longitude,
    } as never)

    check("the typed city is stored verbatim for printing", home.city === "Atlantis")
    check(
      "but the MARKET comes from the coordinates (Geography's)",
      home.serviceability.marketplaceAreaId === AREA("a") && home.serviceability.marketName === "ZZ Market A",
      home.serviceability,
    )
    check("…and so does the customer's market: the area, by its own slug and public name",
      home.market?.id === AREA("a") && home.market.slug === AREA("a") && home.market.name === "ZZ Market A", home.market)
    check("…never the City on the same ground", home.market?.slug !== cityA.slug, home.market)
    check("the country is derived from the pin", home.countryId === countryOne.id && home.serviceability.countryId === countryOne.id)
    check("Geography allows ordering in a zone that takes orders",
      home.serviceability.isEligible && home.serviceability.status === "ELIGIBLE", home.serviceability)
    check("serviceability keys, in the order Go's session serves them",
      Object.keys(home.serviceability).join() === "status,isEligible,marketplaceAreaId,marketName,zoneName,countryId",
      Object.keys(home.serviceability))
    check("market follows serviceability, as in Go's session",
      Object.keys(home).slice(-2).join() === "serviceability,market", Object.keys(home))
    check("…with exactly the keys Go serves", Object.keys(home.market ?? {}).join() === "id,slug,name", home.market)

    // ── 3. Customer-facing zone label ─────────────────────────────────────
    check(
      "serviceability names the zone by publicName, never the operational name",
      home.serviceability.zoneName === "ZZ City A Central",
      home.serviceability.zoneName,
    )

    // ── 4. A contradicting country is REFUSED, not corrected ──────────────
    await rejects(
      "a supplied country that disagrees with the pin is rejected",
      "COUNTRY_MISMATCH",
      () => createAddress(customer.id, {
        addressLine1: "2 City A Street", city: "City A",
        countryId: countryTwo.id,
        latitude: CITY_A.inside.latitude, longitude: CITY_A.inside.longitude,
      } as never),
    )

    check(
      "a supplied country that AGREES with the pin is accepted",
      (await createAddress(customer.id, {
        label: "Agrees", addressLine1: "3 City A Street", city: "City A",
        countryId: countryOne.id,
        latitude: CITY_A.inside.latitude, longitude: CITY_A.inside.longitude,
      } as never)).countryId === countryOne.id,
    )

    // ── 5. Several cities, several countries, one customer ────────────────
    const work = await createAddress(customer.id, {
      label: "Work", addressLine1: "1 City B Street", city: "City B",
      latitude: CITY_B.inside.latitude, longitude: CITY_B.inside.longitude,
    } as never)
    check("a second address in ANOTHER CITY saves",
      work.market?.id === AREA("b") && work.serviceability.marketplaceAreaId === AREA("b"), work)
    check("inside a market but in no zone: eligible, and no zone named (decision 5)",
      work.serviceability.status === "ELIGIBLE" && work.serviceability.zoneName === null, work.serviceability)

    const abroad = await createAddress(customer.id, {
      label: "Mum's place", addressLine1: "1 City C Street", city: "City C",
      latitude: CITY_C.inside.latitude, longitude: CITY_C.inside.longitude,
    } as never)
    check("a third address in ANOTHER COUNTRY saves", abroad.countryId === countryTwo.id)
    check("and resolves to that country's market",
      abroad.serviceability.marketplaceAreaId === AREA("c") && abroad.market?.id === AREA("c"), abroad)

    const account = await prisma.consumerAccount.findUnique({
      where : { id: customer.id },
      select: { countryId: true },
    })
    check(
      "the account adopted the FIRST address's country",
      account?.countryId === countryOne.id,
    )
    check(
      "and it did NOT follow the address abroad — it is a home-market hint, never delivery authority",
      account?.countryId !== countryTwo.id,
    )

    // ── 5b. CASE B — known geography, no operations. KEEP the coordinates ──
    /*
     * The distinction this whole block exists to hold:
     *
     *   "we know where this is and cannot serve it"  ≠  "we do not know where
     *                                                    this is"
     *
     * The first is a delivery address we can store, and a demand signal in a
     * place we might open next. The second has no country to belong to.
     */
    /* The city's own centroid is restricted ground here: a centroid is a map
     * viewport, never a delivery point. */
    const atCentroid = await resolveDiscoveryLocation(CITY_D_CENTROID, null)
    check("the city centroid falls in its own market", atCentroid.serviceability.marketplaceAreaId === AREA("d"))
    check(
      "but Geography refuses ordering there, generically: LOCATION_RESTRICTED",
      atCentroid.serviceability.isEligible === false && atCentroid.serviceability.status === "LOCATION_RESTRICTED",
      atCentroid.serviceability,
    )

    const unlaunched = await createAddress(customer.id, {
      label: "Future home", addressLine1: "1 City D West", city: "City D",
      latitude: CITY_D_CENTROID.latitude, longitude: CITY_D_CENTROID.longitude,
    } as never)
    check(
      "an address on restricted ground inside a known market is still saved",
      unlaunched.serviceability.marketplaceAreaId === AREA("d") && unlaunched.market?.id === AREA("d"),
    )
    check(
      "its coordinates are stored exactly as given — nothing snaps to a centroid or a zone",
      unlaunched.latitude === CITY_D_CENTROID.latitude &&
      unlaunched.longitude === CITY_D_CENTROID.longitude,
    )
    check(
      "and it is reported honestly as LOCATION_RESTRICTED",
      unlaunched.serviceability.isEligible === false &&
      unlaunched.serviceability.status === "LOCATION_RESTRICTED",
      unlaunched.serviceability.status,
    )
    const exposed = JSON.stringify(unlaunched)
    check(
      "…and nothing of the restriction leaks: no category, no reason, no id (decision 16)",
      !exposed.includes("SECURITY") && !exposed.includes(RESTRICTION_REASON) && !exposed.includes("restriction"),
      exposed,
    )

    const paused = await createAddress(customer.id, {
      label: "Paused side", addressLine1: "1 City D East", city: "City D",
      latitude: CITY_D_PAUSED.latitude, longitude: CITY_D_PAUSED.longitude,
    } as never)
    check(
      "an address in a zone not yet open is saved too — the zone opening is temporary, the address is not",
      paused.serviceability.marketplaceAreaId === AREA("d"),
    )
    check(
      "and reports DESTINATION_NOT_OPEN rather than pretending to be deliverable",
      paused.serviceability.status === "DESTINATION_NOT_OPEN" &&
      paused.serviceability.isEligible === false,
      paused.serviceability.status,
    )
    check(
      "a draft zone is never named to a customer",
      paused.serviceability.zoneName === null,
      paused.serviceability.zoneName,
    )

    // ── 6. Defaults are durable and PER CITY; selection is something else ─
    const book = await listAddresses(customer.id)
    check(
      "the book holds every address saved — four cities, two countries, serviceable or not",
      book.length === 6,
      book.length,
    )
    const isDefault = async (id: string) =>
      (await listAddresses(customer.id)).find((a) => a.id === id)?.isDefault === true
    check("the first address in market A became A's default", await isDefault(home.id))
    check("the first address in market B became B's default — A's did not move", await isDefault(work.id))
    check("and the first in market C became C's", await isDefault(abroad.id))

    const perMarket = new Map<string, number>()
    for (const a of await listAddresses(customer.id)) {
      const key = a.market?.id ?? "none"
      if (a.isDefault) perMarket.set(key, (perMarket.get(key) ?? 0) + 1)
    }
    check(
      "no market ever holds more than one default",
      [...perMarket.values()].every((n) => n === 1),
      Object.fromEntries(perMarket),
    )

    const secondA = await createAddress(customer.id, {
      label: "Gym", addressLine1: "2 City A Street", city: "A",
      latitude: CITY_A.inside.latitude + 0.01, longitude: CITY_A.inside.longitude + 0.01,
    } as never)
    check("a second address in a market is not its default", secondA.isDefault === false)

    /* A customer ordering to their Work address has NOT changed their default.
     * The selection is per-device state elsewhere; nothing here records it. */
    const selectedWork = await resolveDiscoveryLocation({ addressId: work.id }, customer.id)
    check(
      "a non-default address can be used as the delivery location",
      selectedWork.serviceability.marketplaceAreaId === AREA("b"),
    )
    check("and using it does not change any default", await isDefault(home.id) && await isDefault(work.id))

    const promoted = await setDefaultAddress(customer.id, secondA.id)
    check("setting a default moves it within its market", promoted.isDefault === true)
    check("the market's previous default lost it", !(await isDefault(home.id)))
    check("and another market's default was untouched", await isDefault(work.id))
    await setDefaultAddress(customer.id, home.id)

    // ── 6b. Your cities (markets), and the default market ─────────────────
    /* The slice 10 regression: a pin outside every City boundary still
     * belongs to the market (area) holding it. City B goes; work stays in B. */
    await prisma.city.delete({ where: { id: cityB.id } })
    let session = await loadAddressBook(customer.id)
    check(
      "every market holding an address is one of the customer's markets — by area, City or no City",
      [AREA("a"), AREA("b"), AREA("c")].every((id) => session.markets.some((m) => m.marketplaceAreaId === id)),
      session.markets.map((m) => m.slug),
    )
    check(
      "each market is named by its area's slug and public name, never a City's",
      session.markets.every((m) => m.slug === m.marketplaceAreaId && m.name.startsWith("ZZ Market ")),
      session.markets,
    )
    check(
      "exactly one market is the default market",
      session.markets.filter((m) => m.isDefault).length === 1,
    )
    check(
      "each market reports its own default address",
      session.markets.find((m) => m.marketplaceAreaId === AREA("a"))?.defaultAddressId === home.id
        && session.markets.find((m) => m.marketplaceAreaId === AREA("b"))?.defaultAddressId === work.id,
    )
    check(
      "each address carries the market whose default it can be (address grouping)",
      session.addresses.filter((a) => a.market?.id === AREA("a")).map((a) => a.label).sort().join()
        === ["Agrees", "Gym", "Home"].join()
        && session.addresses.filter((a) => a.market?.id === AREA("b")).map((a) => a.id).join() === work.id
        && session.addresses.filter((a) => a.market?.id === AREA("d")).length === 2,
      session.addresses.map((a) => [a.label, a.market?.slug]),
    )

    await selectMarket(customer.id, AREA("b"), { isDefault: false })
    session = await loadAddressBook(customer.id)
    check(
      "with no explicit default market, the most recently selected market is the default",
      session.defaultMarketSlug === AREA("b"),
      session.defaultMarketSlug,
    )

    const chosen = await selectMarket(customer.id, AREA("a"), { isDefault: true })
    check("asking for a default market sets it (by the area slug the app sends)", chosen.defaultMarketSlug === AREA("a"))
    await selectMarket(customer.id, AREA("c"), { isDefault: false })
    session = await loadAddressBook(customer.id)
    check(
      "and a later plain selection does NOT displace it",
      session.defaultMarketSlug === AREA("a"),
      session.defaultMarketSlug,
    )
    check("the default market is listed first", session.markets[0]?.marketplaceAreaId === AREA("a"))
    check(
      "the session's defaultAddressId is the DEFAULT MARKET's default address",
      session.defaultAddressId === home.id,
    )
    const dbDefaults = await prisma.consumerMarket.count({
      where: { consumerAccountId: customer.id, isDefault: true },
    })
    check("the database holds exactly one default-market row", dbDefaults === 1, dbDefaults)

    await rejects("an unknown market cannot be selected", "MARKET_NOT_FOUND", () =>
      selectMarket(customer.id, `${MARKER}-nowhere`, { isDefault: false }))
    await rejects("a City's slug is not a market slug", "MARKET_NOT_FOUND", () =>
      selectMarket(customer.id, cityA.slug!, { isDefault: true }))

    /* Through the REAL controller, not a copy of its mapper (bug class #1): a
     * body's isDefault must reach the service, and nothing else may. */
    const viaController = async (slug: string, body: unknown) => {
      let data: unknown = null
      let error: unknown = null
      const req = { params: { slug }, body, customer } as never
      const res = {
        status() { return this },
        json(payload: { data?: unknown }) { data = payload?.data ?? null; return this },
      } as never
      await handleSelectMarket(req, res, ((err: unknown) => { error = err }) as never)
      if (error) throw error
      return data as { defaultMarketSlug: string | null }
    }
    const routed = await viaController(AREA("b"), { isDefault: true, lastSelectedAt: "1999-01-01" })
    check("isDefault in a request body reaches the service", routed.defaultMarketSlug === AREA("b"), routed)
    const stamped = await prisma.consumerMarket.findFirst({
      where : { consumerAccountId: customer.id, marketplaceAreaId: AREA("b") },
      select: { lastSelectedAt: true },
    })
    check(
      "and a client cannot set lastSelectedAt through it",
      (stamped?.lastSelectedAt.getUTCFullYear() ?? 0) > 2000,
      stamped?.lastSelectedAt,
    )
    await viaController(AREA("a"), { isDefault: true })

    // ── 7. A SELECTED address is authoritative ────────────────────────────
    const conflicting = await resolveDiscoveryLocation(
      {
        addressId: home.id,
        /* Coordinates for an entirely different country, sent alongside. A
         * cookie is client-writable, so this is not a hypothetical. */
        latitude : CITY_C.inside.latitude,
        longitude: CITY_C.inside.longitude,
      },
      customer.id,
    )
    check(
      "the address wins over coordinates sent with it",
      conflicting.serviceability.marketplaceAreaId === AREA("a"),
      conflicting.serviceability,
    )

    await rejects(
      "another customer's address cannot be used, and 404s rather than 403s",
      "ADDRESS_NOT_FOUND",
      () => resolveDiscoveryLocation({ addressId: home.id }, stranger.id),
    )

    await rejects(
      "an unknown address is an ERROR — never a silent fall back to the coordinates beside it",
      "ADDRESS_NOT_FOUND",
      () => resolveDiscoveryLocation(
        {
          addressId: "00000000-0000-4000-8000-000000000000",
          latitude : CITY_C.inside.latitude,
          longitude: CITY_C.inside.longitude,
        },
        customer.id,
      ),
    )

    await rejects(
      "an address id with no signed-in customer is refused",
      "AUTH_REQUIRED",
      () => resolveDiscoveryLocation({ addressId: home.id }, null),
    )

    // ── 8. With NO address, the anonymous point path is untouched ─────────
    const anonymous = await resolveDiscoveryLocation(
      { latitude: CITY_B.inside.latitude, longitude: CITY_B.inside.longitude },
      null,
    )
    check("a bare point still resolves for an anonymous visitor", anonymous.serviceability.marketplaceAreaId === AREA("b"))
    /* Market B has no zone at all: inside an authorized area, only
     * restrictions decide (decision 5), and there are none. Whether any
     * kitchen reaches the point is the feed's answer, not this one. */
    check(
      "a point inside a market but in no zone is eligible",
      anonymous.serviceability.isEligible === true && anonymous.serviceability.status === "ELIGIBLE",
      anonymous.serviceability,
    )
    check(
      "a zoneless point names no zone",
      anonymous.serviceability.zoneName === null,
    )

    // ── 9. An edit re-resolves rather than trusting the old row ───────────
    const moved = await updateAddress(customer.id, work.id, {
      label: "Work", addressLine1: "1 City C Street", city: "City B",
      latitude: CITY_C.inside.latitude, longitude: CITY_C.inside.longitude,
    } as never)
    check("moving an address's pin moves its country too", moved.countryId === countryTwo.id)
    check("and its market", moved.serviceability.marketplaceAreaId === AREA("c") && moved.market?.id === AREA("c"), moved)
    check("while the typed city is left exactly as written", moved.city === "City B")

    // ── 10. Country readiness: Geography's COUNTRY_NOT_OPEN ──────────────
    await prisma.country.update({
      where: { id: countryOne.id },
      data : { readyForCustomerOperations: false },
    })

    const closed = await resolveDiscoveryLocation(CITY_A.inside, null)
    check(
      "a point in a country not open to customers is not eligible, with the honest reason",
      closed.serviceability.isEligible === false && closed.serviceability.status === "COUNTRY_NOT_OPEN",
      closed.serviceability,
    )
    await rejects("and no new address is saved there", "OUTSIDE_COVERAGE", () => createAddress(customer.id, {
      addressLine1: "9 Closed Road", city: "A", latitude: CITY_A.inside.latitude, longitude: CITY_A.inside.longitude,
    } as never))
    check(
      "a market in a country that IS open still resolves",
      (await resolveDiscoveryLocation(CITY_C.inside, null)).serviceability.status === "ELIGIBLE",
    )

    await prisma.country.update({
      where: { id: countryOne.id },
      data : { readyForCustomerOperations: true },
    })

    // ── 11. Deleting tidies the book without stranding a market's default ──
    await deleteAddress(customer.id, home.id)
    const remaining = await listAddresses(customer.id)
    check("the deleted address is gone", !remaining.some((a) => a.id === home.id))
    check(
      "and market A's default falls to its remaining address",
      remaining.find((a) => a.id === secondA.id)?.isDefault === true,
    )
    check(
      "while market C's default is untouched",
      remaining.find((a) => a.id === abroad.id)?.isDefault === true,
    )
  } finally {
    await prisma.consumerAddress.deleteMany({ where: { consumer: { email: { startsWith: MARKER } } } })
    await prisma.consumerAccount.deleteMany({ where: { email: { startsWith: MARKER } } })
    await sweepGeography(MARKER)
    await prisma.city.deleteMany({ where: { slug: { startsWith: MARKER } } })
    await prisma.country.deleteMany({ where: { slug: { startsWith: MARKER } } })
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
