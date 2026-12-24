import { prisma, Prisma } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import type {
  CityDiscoveryResult, CustomerCurrency, DiscoveryFilters, DiscoveryOutlet, DiscoveryResult, Serviceability,
} from "@repo/types/backend"

import { flattenCuisineLinks, resolveOutletCuisines, type CuisineTag } from "@/lib/menu/cuisines"
import { sortOutlets, type DiscoverySort, type RankableOutlet } from "./customer.discovery"
import { marketBySlug, pointPolicy, toServiceability, type LatLng } from "./customer.geography"
import {
  SELLABLE_MEAL_WHERE, SELLABLE_MENU_ITEM_WHERE,
  OFFER_SELECT, offerAppliesNow, sortOffersStable, toDiscountOffer, type OfferRow,
} from "@/modules/meals"
import { eligibleMarketOutlets, eligibleOutletsNear, type EligibleMarketOutlet, type MarketRef, type OutletFilter } from "./customer.eligibleOutlets"
import { signKey } from "./customer.presentation"
import { getCurrencyForCountry } from "@/modules/finance"

/*
 * The discovery feed — which restaurants can serve this address, ranked.
 *
 * ─── Shape, and why it is two phases ─────────────────────────────────────────
 *
 * Whether an outlet may be offered is Merchant Management's answer, not a
 * column, and distance cannot be expressed in a Prisma filter. Naively that
 * means loading every outlet with all its relations and filtering afterwards,
 * which is the "scan with a page-shaped hole" this codebase already rejected
 * once for the admin discount list.
 *
 * Instead:
 *
 *   PHASE 1 — which outlets. Go names those that may be offered around the
 *     point (or in the market); a narrow query applies every filter that CAN be
 *     expressed in SQL and selects only the columns ranking needs. Distance is
 *     applied in memory, Geography is asked about every surviving candidate
 *     (customer.eligibleOutlets), and only then is the result sorted, paged and
 *     counted.
 *
 *   PHASE 2 — the full read for ONE page of ids: profile, media, cuisines,
 *     offers. The expensive work is bounded by the page size, not by the city.
 *
 * Go bounds phase 1 and says when it did. The upgrade when a market outgrows it
 * is distance in SQL (PostGIS), at which point phase 1 becomes a normal
 * paginated query — noted here so the next person does not have to rediscover
 * it.
 */

const DEFAULT_PAGE_SIZE  = 20
const MAX_PAGE_SIZE      = 50

// ─── Where the customer is ───────────────────────────────────────────────────

export interface DiscoveryLocationInput {
  latitude ?: number
  longitude?: number
  /** One of the customer's saved addresses. Resolved to its pin server-side, so
   *  a client cannot claim an address is somewhere it is not. */
  addressId?: string
}

/**
 * Turn whatever the client sent into a resolved point.
 *
 * An address id is resolved against the CALLER's own addresses — never by id
 * alone — so one customer cannot read another's location by guessing. An
 * address with no pin is a 400 rather than a silent fallback to raw
 * coordinates: the customer chose that address, and quietly using a different
 * location would be worse than saying so.
 */
/** A resolved point: the coordinates, and Geography's context there. */
export interface ResolvedLocation {
  point         : LatLng
  serviceability: Serviceability
}

async function locate(point: LatLng): Promise<ResolvedLocation> {
  return { point, serviceability: toServiceability(await pointPolicy(point)) }
}

export async function resolveDiscoveryLocation(
  input     : DiscoveryLocationInput,
  customerId: string | null,
): Promise<ResolvedLocation> {
  if (input.addressId) {
    if (!customerId) {
      throw new ApiError(HttpStatus.UNAUTHORIZED, "Sign in to use a saved address.", "AUTH_REQUIRED")
    }
    const address = await prisma.consumerAddress.findFirst({
      where : { id: input.addressId, consumerAccountId: customerId },
      select: { latitude: true, longitude: true },
    })
    if (!address) {
      throw new ApiError(HttpStatus.NOT_FOUND, "Address not found.", "ADDRESS_NOT_FOUND")
    }
    if (address.latitude == null || address.longitude == null) {
      throw new ApiError(
        HttpStatus.BAD_REQUEST,
        "That address has no map location yet. Pin it to see what we deliver there.",
        "ADDRESS_NOT_PINNED",
      )
    }
    return locate({ latitude: address.latitude, longitude: address.longitude })
  }

  if (typeof input.latitude !== "number" || typeof input.longitude !== "number") {
    throw new ApiError(
      HttpStatus.BAD_REQUEST,
      "Tell us where you are before we can show what is available.",
      "LOCATION_REQUIRED",
    )
  }
  if (
    !Number.isFinite(input.latitude) || !Number.isFinite(input.longitude) ||
    Math.abs(input.latitude) > 90 || Math.abs(input.longitude) > 180
  ) {
    throw new ApiError(HttpStatus.BAD_REQUEST, "That is not a valid location.", "INVALID_LOCATION")
  }

  return locate({ latitude: input.latitude, longitude: input.longitude })
}

// ─── The feed ────────────────────────────────────────────────────────────────

export async function discoverOutlets(
  location  : DiscoveryLocationInput,
  filters   : DiscoveryFilters,
  customerId: string | null,
  now       : Date = new Date(),
): Promise<DiscoveryResult> {
  const resolved = await resolveDiscoveryLocation(location, customerId)

  /* The SAME eligible set the meals feed reads: the outlet's radius from this
   * point, then Geography's answer for each outlet and this point. No
   * shortcut on the point's own eligibility: Geography's delivery answer for
   * every outlet already carries it (decision 5), and outside every area it
   * is the outlets' external switches that decide. `serviceability` comes back
   * so the app can say which situation an empty list is. */
  const eligible = await eligibleOutletsNear(resolved.point, buildFilterWhere(filters), now)
  const offersByMerchant = await loadRunningOffers(eligible.map((e) => e.outlet.merchantId))

  type FeedRow = RankableOutlet & {
    merchantId: string
    etaMinMinutes: number
    market: MarketRef
    profile: Profile
    platformDelivers: boolean
  }
  const ranked: FeedRow[] = eligible.map(({ outlet, distanceMeters, eta, isOpenNow, market, profile, platformDelivers }) => {
    const offers = offersByMerchant.get(outlet.merchantId) ?? []
    const liveOffer = offers.find((o) => offerAppliesNow(o, outlet.id, true, now, market.timezone))
    return {
      id            : outlet.id,
      merchantId      : outlet.merchantId,
      market,
      profile,
      platformDelivers,
      distanceMeters,
      rating        : outlet.ratings,
      reviewCount   : outlet.totalReviews,
      etaMinMinutes : eta.minMinutes,
      etaMaxMinutes : eta.maxMinutes,
      isOpenNow,
      hasOffer      : !!liveOffer,
      isFeatured    : outlet.isFeatured,
    }
  })

  // Filters that depend on the computed figures, applied after they exist.
  const narrowed = ranked.filter((row) => {
    if (filters.openNow && !row.isOpenNow) return false
    if (filters.hasOffer && !row.hasOffer) return false
    if (filters.minRating != null && row.rating < filters.minRating) return false
    if (filters.maxDeliveryMinutes != null && row.etaMaxMinutes > filters.maxDeliveryMinutes) return false
    return true
  })

  const sorted = sortOutlets(narrowed, normalizeSort(filters.sort))
  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, filters.pageSize ?? DEFAULT_PAGE_SIZE))
  const slice = sorted.slice((page - 1) * pageSize, page * pageSize)

  const outlets = await hydratePage(
    slice.map((row) => ({
      id            : row.id,
      merchantId      : row.merchantId,
      rating        : row.rating,
      reviewCount   : row.reviewCount,
      isFeatured    : row.isFeatured,
      isOpenNow     : row.isOpenNow,
      distanceMeters: row.distanceMeters,
      eta           : { minMinutes: row.etaMinMinutes, maxMinutes: row.etaMaxMinutes },
      market        : row.market,
      profile       : row.profile,
      platformDelivers: row.platformDelivers,
    })),
    offersByMerchant, now,
  )

  return {
    serviceability: resolved.serviceability,
    outlets,
    total   : sorted.length,
    page,
    pageSize,
    availableCuisines: await countCuisines(sorted),
  }
}

// ─── Phase 1 helpers ─────────────────────────────────────────────────────────

/** Everything a customer filter can say in SQL; what an outlet PRESENTS (its
 *  name to customers, its own cuisines) is read from Go's answer. Anything
 *  needing distance is applied after the query instead. */
function buildFilterWhere(filters: DiscoveryFilters): OutletFilter {
  return (offered) => {
    const presenting = (matches: (profile: Profile) => boolean): Prisma.OutletWhereInput =>
      ({ id: { in: offered.filter((o) => matches(o.profile)).map((o) => o.id) } })
    const clauses: Prisma.OutletWhereInput[] = []

    if (filters.search?.trim()) {
      const search = filters.search.trim()
      /*
       * Searching dish names as well as store names is a real Uber Eats
       * behaviour and the one customers actually expect: typing "pizza" should
       * find the place that sells pizza, not only the place called Pizza.
       */
      clauses.push({
        OR: [
          { name: { contains: search, mode: "insensitive" } },
          presenting((p) => !!p.displayName?.toLowerCase().includes(search.toLowerCase())),
          { meals: { some: { ...SELLABLE_MEAL_WHERE,
            menuItem: { ...SELLABLE_MENU_ITEM_WHERE, name: { contains: search, mode: "insensitive" } } } } },
        ],
      })
    }

    if (filters.cuisineIds?.length) {
      // A store tagged with the cuisine, OR a store that sells a dish tagged with
      // it. Both are legitimate answers to "show me Ethiopian".
      clauses.push({
        OR: [
          presenting((p) => p.cuisineIds.some((id) => filters.cuisineIds!.includes(id))),
          { meals: { some: { ...SELLABLE_MEAL_WHERE,
            menuItem: { ...SELLABLE_MENU_ITEM_WHERE, cuisines: { some: { cuisineId: { in: filters.cuisineIds } } } } } } },
        ],
      })
    }

    if (filters.dietaryTagIds?.length) {
      // Dietary filtering is deliberately DISH-level only. A store tagged
      // "vegetarian-friendly" is a marketing claim; a customer filtering on it
      // wants something they can actually order, and a dietary tag is a safety
      // claim rather than a description (see the food-taxonomy notes).
      clauses.push({
        meals: { some: { ...SELLABLE_MEAL_WHERE,
          menuItem: { ...SELLABLE_MENU_ITEM_WHERE, dietaryTags: { some: { dietaryTagId: { in: filters.dietaryTagIds } } } } } },
      })
    }

    if (filters.freeDelivery) {
      // Explicitly zero, not null. Null means the outlet has not set a fee, which
      // is not a promise that delivery is free.
      clauses.push({ deliveryFeeMinor: 0 })
    }

    return clauses.length > 0 ? { AND: clauses } : {}
  }
}

/**
 * Every offer that could be running, for a set of merchants, in one query.
 *
 * One query for the whole page, never one per outlet — the same rule
 * getMerchantOfferSource follows on the merchant side. The lifecycle and window
 * checks then happen in memory per outlet, because whether an offer applies
 * depends on which outlet it is being asked about.
 */
export async function loadRunningOffers(merchantIds: readonly string[]): Promise<Map<string, OfferRow[]>> {
  const byMerchant = new Map<string, OfferRow[]>()
  if (merchantIds.length === 0) return byMerchant

  const unique = [...new Set(merchantIds)]
  const rows = await prisma.discount.findMany({
    where : {
      merchantId   : { in: unique },
      deletedAt  : null,
      isPaused   : false,
      suspendedAt: null,
    },
    select: { ...OFFER_SELECT, merchantId: true },
  })

  for (const row of rows) {
    const list = byMerchant.get(row.merchantId) ?? []
    list.push(row as unknown as OfferRow)
    byMerchant.set(row.merchantId, list)
  }
  // A card shows the FIRST applying offer, so the order must be stable — the
  // same one leads on every render, never whichever row Postgres returned first.
  for (const [merchantId, list] of byMerchant) byMerchant.set(merchantId, sortOffersStable(list))
  return byMerchant
}

// ─── Phase 2 ─────────────────────────────────────────────────────────────────

/** What the outlet presents to customers, from Go. */
type Profile = EligibleMarketOutlet["profile"]

/** What hydration needs from phase 1. Distance and ETA are NULLABLE because
 *  city-wide browsing has no point to measure from — see CityDiscoveryResult. */
interface HydratableRow {
  id            : string
  merchantId      : string
  rating        : number
  reviewCount   : number
  isFeatured    : boolean
  isOpenNow     : boolean
  distanceMeters: number | null
  eta           : { minMinutes: number; maxMinutes: number } | null
  /** Where the outlet trades: its clock and its currency's country. */
  market        : MarketRef
  profile       : Profile
  /** This outlet's delivery answer for the point (Geography's delivery
   *  policy: the outlet's own zone decides the arrangement, decision 5).
   *  Null while browsing a market with no point. */
  platformDelivers: boolean | null
}

/** The full read, for ONE page of outlets. */
async function hydratePage(
  rows          : ReadonlyArray<HydratableRow>,
  offersByMerchant: Map<string, OfferRow[]>,
  now           : Date,
): Promise<DiscoveryOutlet[]> {
  if (rows.length === 0) return []

  const [details, currencies, cuisines] = await Promise.all([
    prisma.outlet.findMany({
      where : { id: { in: rows.map((r) => r.id) } },
      select: {
        id: true, merchantId: true, name: true,
        deliveryFeeMinor: true, minimumOrderMinor: true,
        /*
         * The cuisines of the dishes THIS outlet actually sells.
         *
         * OutletCuisine used to exist for this and was never written by
         * anything, so every outlet carried an empty list. Deriving it from the
         * menu is strictly better than a stored tag: it cannot go stale, and it
         * is correct per OUTLET for a merchant whose branches sell different
         * things — which a merchant-level tag can never express.
         *
         * Uber Eats shows category tags on a store card; this produces the same
         * thing from data that is already true.
         */
        meals: DISH_CUISINES,
      },
    }),
    currenciesFor(rows.map((r) => r.market.countryId)),
    cuisineTags(rows.map((r) => r.profile)),
  ])

  const byId = new Map(details.map((d) => [d.id, d]))

  // Signing is per image, so it is done for the page only — hence phase 2.
  return Promise.all(rows.map(async (row) => {
    const detail = byId.get(row.id)!
    const { profile } = row
    const offers = offersByMerchant.get(row.merchantId) ?? []
    const liveOffer = offers.find((o) => offerAppliesNow(o, row.id, true, now, row.market.timezone))
    const currency = currencies.get(row.market.countryId)!

    const [logoUrl, coverUrl] = await Promise.all([
      signKey(profile.logoStorageKey),
      signKey(profile.coverStorageKey),
    ])

    return {
      outletId   : detail.id,
      merchantId   : detail.merchantId,
      name       : detail.name,
      // The storefront name is what a customer recognises; the outlet's own
      // name is the branch ("Westlands"). Falls back when unset.
      displayName: profile.displayName ?? detail.name,
      tagline    : profile.tagline,
      logoUrl,
      coverUrl,
      cuisines   : cooks(profile, detail.meals, cuisines),
      rating     : row.rating,
      reviewCount: row.reviewCount,
      isFeatured : row.isFeatured,
      distanceMeters  : row.distanceMeters === null ? null : Math.round(row.distanceMeters),
      eta             : row.eta,
      isOpenNow       : row.isOpenNow,
      deliveryFeeMinor : detail.deliveryFeeMinor,
      minimumOrderMinor: detail.minimumOrderMinor,
      currency,
      offer      : liveOffer ? toDiscountOffer(liveOffer, currency) : null,
      platformDelivers: row.platformDelivers,
    } satisfies DiscoveryOutlet
  }))
}

/** One currency per country on the page — normally exactly one. */
export async function currenciesFor(countryIds: readonly string[]): Promise<Map<string, CustomerCurrency>> {
  const unique = [...new Set(countryIds)]
  const found = await Promise.all(unique.map((id) => getCurrencyForCountry(id)))
  return new Map(unique.map((id, i) => [id, found[i]!]))
}

const CUISINE_SELECT = { id: true, name: true, slug: true } as const

/** The cuisines of the dishes an outlet genuinely sells. */
const DISH_CUISINES = {
  where : SELLABLE_MEAL_WHERE,
  select: { menuItem: { select: { cuisines: { select: { cuisine: { select: CUISINE_SELECT } } } } } },
} as const

/** The catalogue entries of the cuisines these profiles name. */
export async function cuisineTags(profiles: ReadonlyArray<{ cuisineIds: string[] }>): Promise<Map<string, CuisineTag>> {
  const ids = [...new Set(profiles.flatMap((p) => p.cuisineIds))]
  if (ids.length === 0) return new Map()
  const rows = await prisma.cuisine.findMany({ where: { id: { in: ids } }, select: CUISINE_SELECT })
  return new Map(rows.map((c) => [c.id, c]))
}

/**
 * What this outlet cooks: the cuisines it presents, plus those of the dishes it
 * genuinely sells (lib/menu/cuisines).
 *
 * The union, not one or the other. The profile says what the place is about
 * (and is what one with an empty menu still has); the dishes say what is
 * actually on offer here.
 */
function cooks(
  profile: Profile,
  meals  : Array<{ menuItem: { cuisines: Array<{ cuisine: CuisineTag }> } }>,
  tags   : Map<string, CuisineTag>,
): CuisineTag[] {
  return resolveOutletCuisines({
    profileCuisines: profile.cuisineIds.flatMap((id) => tags.get(id) ?? []),
    dishCuisines   : meals.flatMap((meal) => flattenCuisineLinks(meal.menuItem.cuisines)),
  })
}

/**
 * Which cuisines this result set actually contains, and how many OUTLETS each.
 *
 * Computed over the WHOLE result, not the current page, so the filter bar does
 * not change as someone pages — and so it never offers a choice that matches
 * nothing, the same rule listOutletCities follows on the merchant side.
 *
 * ── It counts the same two sources the card and the FILTER already use ─────
 *
 * A cuisine reaches an outlet two ways: its profile names it, or it sells a dish
 * tagged with it. `cooks` shows both on the card and `buildFilterWhere` matches
 * on both, so this facet counts both: narrower than the filter it drives, it
 * would print a cuisine on a card and offer no chip to click.
 *
 * ── Per OUTLET, counted once ───────────────────────────────────────────────
 *
 * The list is outlets, so the number beside a chip must be outlets. Counting
 * join rows made a merchant with three branches worth one and a merchant with six
 * dishes in one cuisine worth six.
 *
 * Bounded like the feed itself: this runs over the whole narrowed set, which
 * Go's own bound already limits.
 */
async function countCuisines(outlets: ReadonlyArray<{ id: string; profile: Profile }>) {
  if (outlets.length === 0) return []

  const [rows, tags] = await Promise.all([
    prisma.outlet.findMany({
      where : { id: { in: outlets.map((o) => o.id) } },
      select: { id: true, meals: DISH_CUISINES },
    }),
    cuisineTags(outlets.map((o) => o.profile)),
  ])
  const dishes = new Map(rows.map((r) => [r.id, r.meals]))

  const counts = new Map<string, { id: string; name: string; slug: string; count: number }>()
  for (const outlet of outlets) {
    /* One outlet contributes at most one to each cuisine, however many of its
     * dishes carry it. `cooks` is the same dedupe on the card. */
    for (const cuisine of cooks(outlet.profile, dishes.get(outlet.id) ?? [], tags)) {
      const existing = counts.get(cuisine.id)
      if (existing) existing.count += 1
      else counts.set(cuisine.id, { ...cuisine, count: 1 })
    }
  }

  return [...counts.values()].sort((a, b) => b.count - a.count || a.name.localeCompare(b.name))
}

// ─── Internal ────────────────────────────────────────────────────────────────

function normalizeSort(sort: string | undefined): DiscoverySort {
  return sort === "DISTANCE" || sort === "RATING" || sort === "DELIVERY_TIME" ? sort : "RELEVANCE"
}

// ─── The city's inventory, with no point ─────────────────────────────────────

/**
 * What DailyBread offers in a CITY, answered without a delivery point.
 *
 * ── Why this exists ────────────────────────────────────────────────────────
 *
 * "Is there decent food in Nairobi?" is asked before anyone hands over an
 * address, and the point-based feed cannot answer it: no coordinates, no feed.
 * That made the marketplace a form — an address wall in front of the only page
 * with real supply. It also answers the second case the address flow needs: a
 * customer whose own address sits in a zone we cannot serve should still see
 * what the city has, clearly marked as undeliverable to them, rather than an
 * empty screen (city inventory and deliverable inventory are different things).
 *
 * ── What it deliberately does NOT answer ───────────────────────────────────
 *
 * No distance, no ETA, no `platformDelivers`, and no serviceability. Every one
 * of those is a function of coordinates; inventing any of them is exactly the
 * fabrication principle 11 refuses. `DiscoveryOutlet` carries them as NULL
 * here, and the card renders without them rather than with a guess.
 *
 * ── What it still enforces ─────────────────────────────────────────────────
 *
 * The same visibility rules as the located feed: Merchant Management must offer
 * the outlet, and place it in this market. A kitchen whose zone does not take
 * orders is not market inventory — nobody may buy from it, so listing it would
 * advertise something that cannot be bought from any address at all.
 *
 * The market itself is Geography's (one listed market by slug); null when it
 * is not listed, which the controller answers 404.
 */
export async function discoverCityOutlets(
  citySlug: string,
  filters : DiscoveryFilters,
  now     : Date = new Date(),
): Promise<CityDiscoveryResult | null> {
  const found = await marketBySlug(citySlug)
  if (!found) return null
  const market = marketRefOf(found)

  /* The same eligible set the market's meals read. */
  const eligible = await eligibleMarketOutlets(market, buildFilterWhere(filters), now)
  const offersByMerchant = await loadRunningOffers(eligible.map((e) => e.outlet.merchantId))

  const rows = eligible.map(({ outlet, isOpenNow, profile, market: trades }) => {
    const offers = offersByMerchant.get(outlet.merchantId) ?? []
    return {
      id         : outlet.id,
      merchantId   : outlet.merchantId,
      name       : outlet.name,
      rating     : outlet.ratings,
      reviewCount: outlet.totalReviews,
      isFeatured : outlet.isFeatured,
      isOpenNow,
      hasOffer   : offers.some((o) => offerAppliesNow(o, outlet.id, true, now, market.timezone)),
      /* No point, so no honest value for either. */
      distanceMeters: null,
      eta           : null,
      market: trades,
      profile,
      platformDelivers: null,
    }
  })

  const narrowed = rows.filter((row) => {
    if (filters.openNow && !row.isOpenNow) return false
    if (filters.hasOffer && !row.hasOffer) return false
    if (filters.minRating != null && row.rating < filters.minRating) return false
    /* `maxDeliveryMinutes` is the one filter this mode cannot answer — it
     * needs an ETA, which needs a point. It is therefore not OFFERED here
     * either: silently ignoring a filter a customer set is worse than the
     * filter being absent from the mode. (`freeDelivery` is answerable and is
     * applied in SQL above, being the outlet's own configured fee.) */
    return true
  })

  /*
   * Ranking without a point. `sortOutlets` cannot help — every one of its
   * orders is distance- or ETA-derived. Featured first, then rating, then name
   * so the list is stable between renders rather than shuffling on each load.
   */
  const sorted = [...narrowed].sort((a, b) =>
    Number(b.isFeatured) - Number(a.isFeatured) ||
    b.rating - a.rating ||
    a.name.localeCompare(b.name),
  )

  const page = Math.max(1, filters.page ?? 1)
  const pageSize = Math.min(MAX_PAGE_SIZE, Math.max(1, filters.pageSize ?? DEFAULT_PAGE_SIZE))
  const slice = sorted.slice((page - 1) * pageSize, page * pageSize)

  const outlets = await hydratePage(slice, offersByMerchant, now)

  return {
    city   : found.city,
    outlets,
    total  : sorted.length,
    page,
    pageSize,
    availableCuisines: await countCuisines(sorted),
  }
}

/** A Geography market as this module carries it. */
export function marketRefOf(m: { city: { id: string; name: string; slug: string; timezone: string }; country: { id: string } }): MarketRef {
  return { id: m.city.id, name: m.city.name, slug: m.city.slug, timezone: m.city.timezone, countryId: m.country.id }
}
