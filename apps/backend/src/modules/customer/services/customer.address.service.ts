import { prisma } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { logger } from "@/lib/pino/logger"
import type {
  CustomerAddress, CustomerMarket, UpsertCustomerAddressRequest,
} from "@repo/types/backend"
import { listedMarkets, pointPolicies, pointPolicy, toServiceability, type LatLng } from "./customer.geography"
import { resolveCustomerMarkets, type ListedMarketInfo } from "./customer.markets"

/*
 * The customer's address book.
 *
 * An address is the anchor for everything else: it decides which restaurants
 * exist for this person, what delivery costs and eventually where the food
 * goes. So each one is returned with its RESOLVED serviceability rather than as
 * bare text — a customer who saves an address we cannot deliver to should be
 * told at the moment they save it, not when they have filled a basket.
 *
 * Serviceability is resolved on READ, never stored. Geography changes when an
 * admin edits an area, a zone or a restriction, and a stored answer would
 * quietly go stale with nothing to refresh it — the same derived-not-stored
 * rule the go-live resolvers and discount state follow.
 *
 * Who decides what (geography slice 10): the address, its persistence and the
 * customer's markets are this module's. Where a pin falls — market, zone,
 * country, destination policy — is Geography's (customer.geography.ts), asked
 * once per book for every pin, and copied, never re-derived. The customer's
 * markets ("Your cities", per-market defaults; ConsumerMarket) are keyed by
 * the listed MarketplaceArea: an address belongs to the market Geography
 * places its pin in, while that market is listed. No City is involved.
 */

const addressLog = logger.child({ module: "customer-address-service" })

/** A person with more addresses than this is not using an address book. */
const MAX_ADDRESSES = 20

const ADDRESS_SELECT = {
  id: true, label: true, addressLine1: true, addressLine2: true,
  city: true, postalCode: true, countryId: true,
  latitude: true, longitude: true, createdAt: true,
} as const

type AddressRow = {
  id: string; label: string | null; addressLine1: string; addressLine2: string | null
  city: string; postalCode: string | null; countryId: string
  latitude: number; longitude: number; createdAt: Date
}

/** Resolved at the response boundary, on every read, for the whole book at
 *  once: one Geography call (batched) for every pin. Every saved address has a
 *  pin — that is what makes it a delivery destination — so there is always a
 *  real answer to give. `isDefault` is filled in by `loadAddressBook`, the only
 *  place that can know it: defaults are per MARKET. */
async function presentAll(rows: AddressRow[], listed: ReadonlyMap<string, ListedMarketInfo>): Promise<CustomerAddress[]> {
  const policies = await pointPolicies(rows.map((r) => ({ latitude: r.latitude, longitude: r.longitude })), new Date())
  return rows.map((row, i) => {
    const market = listedMarketAt(policies[i]!.placement.marketplaceAreaId, listed)
    return {
      id          : row.id,
      label       : row.label,
      addressLine1: row.addressLine1,
      addressLine2: row.addressLine2,
      city        : row.city,
      postalCode  : row.postalCode,
      countryId   : row.countryId,
      latitude    : row.latitude,
      longitude   : row.longitude,
      isDefault   : false,
      createdAt   : row.createdAt.toISOString(),
      serviceability: toServiceability(policies[i]!),
      market        : market ? { id: market.id, slug: market.slug, name: market.name } : null,
    }
  })
}

export interface AddressBook {
  addresses       : CustomerAddress[]
  markets         : CustomerMarket[]
  defaultMarketSlug: string | null
  defaultAddressId : string | null
}

/** Every listed market, by area id (Geography's list, read on every call). */
async function listedMarketMap(): Promise<Map<string, ListedMarketInfo>> {
  return new Map((await listedMarkets()).map((m) => [m.id, m]))
}

/** The listed market an area id names, or null: a pin placed in no area, or
 *  in one customers cannot browse (draft, retired, country closed), joins no
 *  market. */
function listedMarketAt(areaId: string | null, listed: ReadonlyMap<string, ListedMarketInfo>): ListedMarketInfo | null {
  return areaId ? listed.get(areaId) ?? null : null
}

/**
 * The whole book: every address with its live serviceability, the customer's
 * markets, and the defaults — resolved together, once, by the pure rule in
 * customer.markets.ts.
 *
 * Everything that reports an address back goes through here, so a write can
 * never answer with a different default than the next read would.
 */
export async function loadAddressBook(customerId: string): Promise<AddressBook> {
  const [rows, marketRows, listed] = await Promise.all([
    prisma.consumerAddress.findMany({
      where  : { consumerAccountId: customerId },
      select : ADDRESS_SELECT,
      orderBy: { createdAt: "desc" },
    }),
    prisma.consumerMarket.findMany({
      where : { consumerAccountId: customerId },
      select: { marketplaceAreaId: true, isDefault: true, defaultAddressId: true, lastSelectedAt: true },
    }),
    listedMarketMap(),
  ])

  const addresses = await presentAll(rows, listed)

  const resolved = resolveCustomerMarkets({
    rows     : marketRows,
    addresses: addresses.map((a, i) => ({
      id: a.id, marketplaceAreaId: a.market?.id ?? null, createdAt: rows[i]!.createdAt,
    })),
    listed,
  })

  for (const address of addresses) {
    const marketId = address.market?.id ?? null
    address.isDefault = marketId !== null && resolved.defaultAddressByMarket.get(marketId) === address.id
  }

  const defaultMarket = resolved.markets.find((m) => m.marketplaceAreaId === resolved.defaultMarketId) ?? null

  return {
    addresses,
    markets          : resolved.markets,
    defaultMarketSlug: defaultMarket?.slug ?? null,
    defaultAddressId : defaultMarket?.defaultAddressId ?? null,
  }
}

export async function listAddresses(customerId: string): Promise<CustomerAddress[]> {
  return (await loadAddressBook(customerId)).addresses
}

/** One address as the book sees it — with its per-market default resolved. */
async function presentFromBook(customerId: string, addressId: string): Promise<CustomerAddress> {
  const found = (await loadAddressBook(customerId)).addresses.find((a) => a.id === addressId)
  if (!found) throw new ApiError(HttpStatus.NOT_FOUND, "Address not found.", "ADDRESS_NOT_FOUND")
  return found
}

export async function createAddress(
  customerId: string,
  input     : UpsertCustomerAddressRequest,
): Promise<CustomerAddress> {
  const { marketplaceAreaId, ...data } = await validate(input)

  const existing = await prisma.consumerAddress.count({ where: { consumerAccountId: customerId } })
  if (existing >= MAX_ADDRESSES) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "You have reached the maximum number of saved addresses. Remove one first.",
      "TOO_MANY_ADDRESSES",
    )
  }

  const created = await prisma.$transaction(async (tx) => {
    const row = await tx.consumerAddress.create({
      data  : { ...data, consumerAccountId: customerId },
      select: ADDRESS_SELECT,
    })

    /*
     * Saving an address in a market makes that market one of theirs. The
     * address becomes the market's default only when asked, or when the
     * market has none yet — the first address in Mombasa is the Mombasa
     * default without displacing the Nairobi one. A pin in an area that is
     * not listed (a draft, say) is saved and joins no market.
     */
    if (marketplaceAreaId) {
      const market = await tx.consumerMarket.upsert({
        where : { consumerAccountId_marketplaceAreaId: { consumerAccountId: customerId, marketplaceAreaId } },
        create: { consumerAccountId: customerId, marketplaceAreaId, defaultAddressId: row.id },
        update: { lastSelectedAt: new Date() },
        select: { id: true, defaultAddressId: true },
      })
      if (input.isDefault === true || market.defaultAddressId === null) {
        await tx.consumerMarket.update({ where: { id: market.id }, data: { defaultAddressId: row.id } })
      }
    }

    /*
     * Adopt the country from the customer's first address when the account has
     * none. ConsumerAccount.countryId decides which market they are in, and
     * Clerk never tells us — an address is the first moment we actually know.
     * Never overwritten afterwards: a traveller saving an address abroad should
     * not silently change the market their account belongs to.
     */
    await tx.consumerAccount.updateMany({
      where: { id: customerId, countryId: null },
      data : { countryId: row.countryId },
    })

    return row
  })

  addressLog.info({ customerId, addressId: created.id }, "Address created")
  return presentFromBook(customerId, created.id)
}

export async function updateAddress(
  customerId: string,
  addressId : string,
  input     : UpsertCustomerAddressRequest,
): Promise<CustomerAddress> {
  await assertOwned(customerId, addressId)
  const { marketplaceAreaId, ...data } = await validate(input)

  await prisma.$transaction(async (tx) => {
    await tx.consumerAddress.update({ where: { id: addressId }, data, select: { id: true } })
    /* A moved pin may now be in another market; the old market's stored
     * default simply stops being honoured on the next read. Asking for default
     * makes it the default of the market it is in NOW. */
    if (input.isDefault === true && marketplaceAreaId) {
      await makeMarketDefault(tx, customerId, marketplaceAreaId, addressId)
    }
  })

  return presentFromBook(customerId, addressId)
}

/**
 * Make this address the default FOR ITS MARKET.
 *
 * Per market, not per account: choosing Kilimani as the Nairobi default leaves
 * the Mombasa default exactly where it was. The market is the listed one
 * Geography places the pin in right now, never one the client names.
 */
export async function setDefaultAddress(customerId: string, addressId: string): Promise<CustomerAddress> {
  const row = await prisma.consumerAddress.findFirst({
    where : { id: addressId, consumerAccountId: customerId },
    select: { latitude: true, longitude: true },
  })
  if (!row) throw new ApiError(HttpStatus.NOT_FOUND, "Address not found.", "ADDRESS_NOT_FOUND")

  const market = await marketAt(row)
  if (!market) {
    throw new ApiError(
      HttpStatus.CONFLICT,
      "That address is no longer inside a market we operate in, so it cannot be a default.",
      "ADDRESS_OUTSIDE_MARKETS",
    )
  }

  await prisma.$transaction((tx) => makeMarketDefault(tx, customerId, market.id, addressId))
  return presentFromBook(customerId, addressId)
}

/**
 * Remove an address.
 *
 * A hard delete, unlike almost everything else in this codebase, and
 * deliberately: an address is the customer's own data with no downstream
 * references today, and "delete my address" should mean it is gone. When orders
 * exist they will SNAPSHOT the delivery address onto the order rather than
 * pointing at this row — an order has to remain readable after the customer
 * tidies their address book, and a foreign key would make that impossible.
 *
 * A market that named it as its default is cleared by the foreign key
 * (SetNull), and that market falls back to its newest remaining address — so
 * a market with addresses never ends up with no default.
 */
export async function deleteAddress(customerId: string, addressId: string): Promise<{ id: string }> {
  await assertOwned(customerId, addressId)
  await prisma.consumerAddress.delete({ where: { id: addressId } })
  addressLog.info({ customerId, addressId }, "Address deleted")
  return { id: addressId }
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

async function makeMarketDefault(tx: Tx, customerId: string, marketplaceAreaId: string, addressId: string) {
  await tx.consumerMarket.upsert({
    where : { consumerAccountId_marketplaceAreaId: { consumerAccountId: customerId, marketplaceAreaId } },
    create: { consumerAccountId: customerId, marketplaceAreaId, defaultAddressId: addressId },
    update: { defaultAddressId: addressId },
  })
}

/** The listed market Geography places a pin in now, or null. */
async function marketAt(point: LatLng): Promise<ListedMarketInfo | null> {
  const [placed, listed] = await Promise.all([pointPolicy(point), listedMarketMap()])
  return listedMarketAt(placed.placement.marketplaceAreaId, listed)
}

// ─── Internal ────────────────────────────────────────────────────────────────

async function assertOwned(customerId: string, addressId: string) {
  const row = await prisma.consumerAddress.findFirst({
    where : { id: addressId, consumerAccountId: customerId },
    select: { id: true },
  })
  // 404 rather than 403 for someone else's address: an opaque id must not be
  // probeable, the same rule the admin module applies for scope.
  if (!row) throw new ApiError(HttpStatus.NOT_FOUND, "Address not found.", "ADDRESS_NOT_FOUND")
  return row
}

/**
 * What the client may say, and what the server decides.
 *
 * The client supplies the human-readable lines, a label, and the COORDINATES
 * its location flow produced. Everything geographic is derived from those
 * coordinates:
 *
 *   • the market and country are Geography's (point policy at the pin) and
 *     never read from `city`, which is kept purely so the address prints the
 *     way its owner wrote it; an address in Mombasa is a Kenyan address
 *     whatever the caller claimed;
 *   • the customer's market (ConsumerMarket) is the listed MarketplaceArea
 *     Geography places the pin in, if any — the same placement, so the two
 *     can never disagree.
 *
 * A supplied `countryId` is treated as a cross-check and nothing more. When it
 * disagrees with the pin the request is REFUSED rather than quietly corrected:
 * the two statements cannot both be what the customer meant, and silently
 * keeping one would save an address they never entered (the same reasoning as
 * marketing's INVALID_SCOPE).
 */
async function validate(input: UpsertCustomerAddressRequest) {
  const addressLine1 = text(input.addressLine1, "addressLine1", 200, true)
  const city = text(input.city, "city", 100, true)

  const latitude  = coordinate(input.latitude, 90, "latitude")
  const longitude = coordinate(input.longitude, 180, "longitude")

  // Half a pin is not a pin. Accepting one coordinate would store a point on
  // the equator or the prime meridian and quietly treat it as real.
  if ((latitude === null) !== (longitude === null)) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "A map location needs both a latitude and a longitude.",
      "INCOMPLETE_LOCATION",
    )
  }

  // A delivery address without a point cannot take part in serviceability: it
  // cannot be checked for coverage, cannot anchor a feed and cannot receive
  // food. Saving one would leave the customer holding something that looks
  // like an address and is not a destination.
  if (latitude === null || longitude === null) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "Pick this address on the map so we know exactly where to deliver.",
      "LOCATION_REQUIRED",
    )
  }

  /* Geography's answer for the pin — the same call discovery makes, so an
   * address can never disagree with the feed rendered from it. */
  const [placed, listed] = await Promise.all([pointPolicy({ latitude, longitude }), listedMarketMap()])
  const serviceability = toServiceability(placed)

  /* Outside every market, or in a country not open to customers, there is no
   * market to describe, now or later. This is the only place a save is
   * refused on geography: a point INSIDE an open market is saved whatever its
   * zone or a restriction says, because those are temporary and the address
   * book reports them on every read. */
  if (serviceability.countryId === null || serviceability.status === "COUNTRY_NOT_OPEN") {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "We do not deliver anywhere near that spot yet, so it cannot be saved as a delivery address.",
      "OUTSIDE_COVERAGE",
    )
  }

  const countryId = serviceability.countryId

  const claimed = text(input.countryId, "countryId", 64, false)
  if (claimed && claimed !== countryId) {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "That map location is not in the country you chose.",
      "COUNTRY_MISMATCH",
    )
  }

  return {
    /** Not an address column — handed back so the caller can record the
     *  market as one of the customer's; null when the pin is in no listed
     *  market. */
    marketplaceAreaId: listedMarketAt(placed.placement.marketplaceAreaId, listed)?.id ?? null,
    label       : text(input.label, "label", 40, false),
    addressLine1,
    addressLine2: text(input.addressLine2, "addressLine2", 200, false),
    city,
    postalCode  : text(input.postalCode, "postalCode", 20, false),
    countryId,
    latitude,
    longitude,
  }
}

function text(value: unknown, field: string, max: number, required: true): string
function text(value: unknown, field: string, max: number, required: false): string | null
function text(value: unknown, field: string, max: number, required: boolean): string | null {
  if (value == null || value === "") {
    if (required) throw new ApiError(HttpStatus.BAD_REQUEST, `${label(field)} is required.`, "FIELD_REQUIRED")
    return null
  }
  if (typeof value !== "string") {
    throw new ApiError(HttpStatus.BAD_REQUEST, `${label(field)} is not valid.`, "FIELD_INVALID")
  }
  const trimmed = value.trim()
  if (required && trimmed.length === 0) {
    throw new ApiError(HttpStatus.BAD_REQUEST, `${label(field)} is required.`, "FIELD_REQUIRED")
  }
  if (trimmed.length > max) {
    throw new ApiError(HttpStatus.BAD_REQUEST, `${label(field)} is too long.`, "FIELD_TOO_LONG")
  }
  return trimmed.length === 0 ? null : trimmed
}

function coordinate(value: unknown, limit: number, field: string): number | null {
  if (value == null) return null
  if (typeof value !== "number" || !Number.isFinite(value) || Math.abs(value) > limit) {
    throw new ApiError(HttpStatus.BAD_REQUEST, `That ${field} is not valid.`, "INVALID_LOCATION")
  }
  return value
}

function label(field: string): string {
  return field
    .replace(/([A-Z])/g, " $1")
    .replace(/^./, (c) => c.toUpperCase())
    .replace(/\s(\d)/, " $1")
}
