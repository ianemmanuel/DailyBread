import { prisma, type Prisma } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { isGroupRequired } from "@/lib/pricing/line"
import type {
  MealDetail, Storefront, StorefrontDelivery, StorefrontMenuItem, StorefrontSection, StorefrontModifierGroup,
} from "@repo/types/backend"
import { distanceTo, estimateDelivery } from "./customer.discovery"
import { cuisineTags, resolveDiscoveryLocation, type DiscoveryLocationInput } from "./customer.discovery.service"
import { offeredOutlet, reaching, type MarketRef } from "./customer.eligibleOutlets"
import type { OfferedOutlet } from "@/lib/outlets"
import {
  SELLABLE_MEAL_WHERE, MEAL_IMAGE_SELECT, presentMealImage,
  offerAppliesNow, priceAtOutlet, sortOffersStable, toDiscountOffer,
  type OfferRow, type OutletClock,
} from "@/modules/meals"
import {
  breakdownFor, getCountryTaxProfile, loadMerchantOffers, signKey,
} from "./customer.presentation"
import { getCurrencyForCountry } from "@/modules/finance"

/*
 * One storefront, and everything on its menu.
 *
 * The prices here are the ones the customer is quoted, so every figure is
 * resolved server-side: the outlet's own price where it overrides the catalog,
 * the best applicable offer, and the tax the market charges. The client renders
 * what comes back and calculates nothing — the standing rule, and the reason
 * this is a single read rather than a bundle of ingredients.
 *
 * Deliberately ONE query for the menu rather than one per section or per dish.
 * A menu is read far more often than it is written, and it is the page a
 * customer waits on.
 */

/** A dish the customer may never see is a 404, not an empty menu. */
const MENU_ITEM_SELECT = {
  id: true, name: true, description: true, portionSize: true,
  basePriceMinor: true, taxCategoryId: true,
  images: MEAL_IMAGE_SELECT, prepTimeMinutes: true,
  sectionId: true, position: true,
  section: { select: { id: true, name: true, position: true } },
  cuisines   : { select: { cuisine   : { select: { id: true, name: true, slug: true } } } },
  dietaryTags: { select: { dietaryTag: { select: { id: true, name: true, slug: true } } } },
  modifierGroups: {
    orderBy: { position: "asc" },
    select : {
      position: true,
      group   : {
        select: {
          id: true, name: true, description: true,
          minSelect: true, maxSelect: true, deletedAt: true, reviewStatus: true,
          options: {
            where  : { deletedAt: null },
            orderBy: { position: "asc" },
            select : { id: true, name: true, priceDeltaMinor: true, isAvailable: true },
          },
        },
      },
    },
  },
} as const

/**
 * The storefront a customer opens.
 *
 * `location` is optional: a customer can open a link to a restaurant before
 * telling us where they are, and refusing to render the menu until they do
 * would break every shared link. Distance, the delivery estimate and the
 * delivery verdict are simply null in that case, which the client shows as
 * "set your address for delivery times" rather than as a broken card.
 *
 * When it IS given — a saved `addressId` (resolved against the caller's own
 * book, never by id alone) or a point — it goes through the same resolver the
 * located feeds use, and the verdict is the same eligibility test.
 */
export async function getStorefront(
  outletId  : string,
  location  : DiscoveryLocationInput | null,
  customerId: string | null,
  now       : Date = new Date(),
): Promise<Storefront> {
  /*
   * 404, never 403. An outlet that may not trade — suspended, not cleared, in a
   * zone that takes no orders — is indistinguishable from one that does not
   * exist: the same "opaque ids do not leak" rule the admin module applies for
   * scope. A customer has no business learning that a guessed id belongs to a
   * real business that happens to be suspended.
   */
  const offer = await offeredOutlet(outletId, now)
  const outlet = offer && await prisma.outlet.findUnique({
    where : { id: offer.id },
    select: {
      id: true, merchantId: true, name: true,
      addressLine1: true, neighborhood: true, latitude: true, longitude: true,
      phone: true, ratings: true, totalReviews: true,
      deliveryFeeMinor: true, minimumOrderMinor: true,
      merchant: {
        select: {
          countryId: true,
          merchantProfile: {
            select: { dietaryTags: { select: { dietaryTag: { select: { id: true, name: true, slug: true } } } } },
          },
        },
      },
    },
  })
  if (!offer || !outlet) throw new ApiError(HttpStatus.NOT_FOUND, "Restaurant not found.", "OUTLET_NOT_FOUND")
  const { market: city, profile, acceptingOrders: isOpenNow } = offer

  const [items, offers, currency, taxProfile, cuisines, resolved] = await Promise.all([
    loadMenu(outlet.merchantId, outlet.id),
    loadMerchantOffers(outlet.merchantId),
    getCurrencyForCountry(outlet.merchant.countryId),
    getCountryTaxProfile(outlet.merchant.countryId),
    cuisineTags([profile]),
    location ? resolveDiscoveryLocation(location, customerId) : Promise.resolve(null),
  ])

  /* The outlet's own clock decides every daily window, and a stable order means
   * the chips lead with the same offer on every render. `true`: an outlet that
   * reaches this point is trading. */
  const clock: OutletClock = { id: outlet.id, timeZone: city.timezone }
  const liveOffers = sortOffersStable(
    offers.filter((o) => offerAppliesNow(o, outlet.id, true, now, city.timezone)),
  )
  const [logoUrl, coverUrl] = await Promise.all([
    signKey(profile.logoStorageKey),
    signKey(profile.coverStorageKey),
  ])

  const sections = buildSections(items, {
    liveOffers, clock, now, currency, taxProfile, isOpenNow,
  })

  const distanceMeters = resolved
    ? Math.round(distanceTo(resolved.point, { latitude: outlet.latitude, longitude: outlet.longitude }))
    : null

  return {
    outletId    : outlet.id,
    merchantId    : outlet.merchantId,
    name        : outlet.name,
    displayName : profile.displayName ?? outlet.name,
    tagline     : profile.tagline,
    description : profile.description,
    logoUrl,
    coverUrl,
    addressLine1: outlet.addressLine1,
    neighborhood: outlet.neighborhood,
    latitude    : outlet.latitude,
    longitude   : outlet.longitude,
    phone       : outlet.phone,
    rating      : outlet.ratings,
    reviewCount : outlet.totalReviews,
    cuisines    : profile.cuisineIds.flatMap((id) => cuisines.get(id) ?? []),
    dietaryTags : (outlet.merchant.merchantProfile?.dietaryTags ?? []).map((d) => d.dietaryTag),
    currency,
    deliveryFeeMinor : outlet.deliveryFeeMinor,
    minimumOrderMinor: outlet.minimumOrderMinor,
    isOpenNow,
    // An outlet that may not trade was a 404 above, so what is left is whether
    // it is open right now.
    isAcceptingOrders: isOpenNow,
    hours : offer.hours ?? [],
    offers: liveOffers.map((o) => toDiscountOffer(o, currency)),
    distanceMeters,
    eta   : distanceMeters === null
      ? null
      : estimateDelivery(distanceMeters, slowestPrep(items)),
    city    : marketCity(city),
    delivery: resolved ? await deliveryVerdict(resolved, offer, now) : null,
    sections,
  }
}

/**
 * Does this outlet deliver to the resolved point? This outlet must be in the
 * set the located feeds read — its radius, then Geography's delivery policy
 * for it and the point — the one eligibility authority, asked about this
 * outlet alone, so the storefront and the feeds cannot disagree. Not an order
 * decision: checkout decides that.
 */
async function deliveryVerdict(
  resolved: Awaited<ReturnType<typeof resolveDiscoveryLocation>>,
  offer   : OfferedOutlet,
  now     : Date,
): Promise<StorefrontDelivery> {
  const deliversHere = (await reaching(resolved.point, [offer], undefined, now)).length > 0
  return { serviceability: resolved.serviceability, deliversHere }
}

// ─── One meal ────────────────────────────────────────────────────────────────

/**
 * `GET /meals/:mealId` — one dish at one outlet, in full.
 *
 * The same gates as the storefront, in the same order: the Meal must pass the
 * meals module's own SELLABLE_MEAL_WHERE (not deleted from the outlet, not
 * archived, not hidden by moderation), and its outlet must be one a customer
 * may be offered. Anything else is a 404 — an opaque id does not say which gate
 * it failed (principle 6).
 *
 * A SOLD-OUT meal is still found and shown as unavailable, exactly as its
 * storefront shows it: it exists at that outlet, it just cannot be ordered
 * now. Only discovery FEEDS leave sold-out meals out.
 */
export async function getMealDetail(mealId: string, now: Date = new Date()): Promise<MealDetail> {
  const meal = await prisma.meal.findFirst({
    where : { id: mealId, ...SELLABLE_MEAL_WHERE },
    select: {
      id: true, isAvailable: true, priceMinorOverride: true,
      menuItem: { select: MENU_ITEM_SELECT },
      outlet  : {
        select: {
          id: true, merchantId: true, name: true, neighborhood: true,
          merchant: { select: { countryId: true } },
        },
      },
    },
  })
  const offer = meal && await offeredOutlet(meal.outlet.id, now)
  if (!meal || !offer) throw new ApiError(HttpStatus.NOT_FOUND, "Meal not found.", "MEAL_NOT_FOUND")

  const outlet = meal.outlet
  const { market: city, profile, acceptingOrders: isOpenNow } = offer

  const [offers, currency, taxProfile, logoUrl] = await Promise.all([
    loadMerchantOffers(outlet.merchantId),
    getCurrencyForCountry(outlet.merchant.countryId),
    getCountryTaxProfile(outlet.merchant.countryId),
    signKey(profile.logoStorageKey),
  ])

  const liveOffers = sortOffersStable(
    offers.filter((o) => offerAppliesNow(o, outlet.id, true, now, city.timezone)),
  )

  const { id: menuItemId, mealId: _mealId, ...item } = presentItem(meal.menuItem, meal, {
    liveOffers, clock: { id: outlet.id, timeZone: city.timezone }, now, currency, taxProfile, isOpenNow,
  })
  const section = meal.menuItem.section

  return {
    mealId    : meal.id,
    menuItemId,
    outletId  : outlet.id,
    ...item,
    section   : section ? { id: section.id, name: section.name } : null,
    currency,
    outlet    : {
      outletId   : outlet.id,
      name       : outlet.name,
      displayName: profile.displayName ?? outlet.name,
      logoUrl,
      neighborhood: outlet.neighborhood,
    },
    city      : marketCity(city),
  }
}

// ─── Menu ────────────────────────────────────────────────────────────────────

type MenuRow = Awaited<ReturnType<typeof loadMenu>>[number]
type MenuItemRow = Prisma.MenuItemGetPayload<{ select: typeof MENU_ITEM_SELECT }>

/**
 * Every dish this outlet sells, with its per-outlet row attached.
 *
 * Ordered exactly as the merchant authored it — section position, then the dish's
 * position inside its section, then name as a stable tie-break. That is the
 * same ordering the merchant's own arrange screen writes, so what the customer
 * sees is what the merchant arranged.
 *
 * Unsectioned dishes sort AFTER every section, which is why the nulls-last
 * handling exists below: a section is a deliberate grouping and the leftovers
 * belong underneath it.
 */
async function loadMenu(merchantId: string, outletId: string) {
  return prisma.menuItem.findMany({
    where: {
      merchantId,
      // Only dishes actually offered at THIS outlet. The Meal row is what makes
      // a catalog entry sellable at a location.
      outletMeals: { some: { ...SELLABLE_MEAL_WHERE, outletId } },
    },
    select: {
      ...MENU_ITEM_SELECT,
      outletMeals: {
        where : { outletId, deletedAt: null },
        select: { id: true, isAvailable: true, priceMinorOverride: true },
      },
    },
    orderBy: [{ position: "asc" }, { name: "asc" }],
  })
}

/** What pricing and availability a presented item is judged against — the
 *  outlet's clock and live offers, the market's currency and tax. */
interface ItemContext {
  liveOffers: OfferRow[]
  clock     : OutletClock
  now       : Date
  currency  : Awaited<ReturnType<typeof getCurrencyForCountry>>
  taxProfile: Awaited<ReturnType<typeof getCountryTaxProfile>>
  isOpenNow : boolean
}

function buildSections(items: MenuRow[], context: ItemContext): StorefrontSection[] {
  // loadMenu only returns dishes with a live Meal at this outlet.
  const presented = items.map((item) => presentItem(item, item.outletMeals[0]!, context))

  // Group preserving the merchant's authored order. A Map keeps insertion order,
  // so sorting the sections once is enough.
  const buckets = new Map<string, { id: string; name: string; position: number; items: StorefrontMenuItem[] }>()

  items.forEach((item, index) => {
    const key = item.section?.id ?? "__unsectioned__"
    const bucket = buckets.get(key) ?? {
      id      : item.section?.id ?? "unsectioned",
      name    : item.section?.name ?? "More",
      // Unsectioned dishes sort after every real section.
      position: item.section?.position ?? Number.MAX_SAFE_INTEGER,
      items   : [],
    }
    bucket.items.push(presented[index]!)
    buckets.set(key, bucket)
  })

  return [...buckets.values()]
    .sort((a, b) => a.position - b.position || a.name.localeCompare(b.name))
    .map(({ id, name, items: sectionItems }) => ({ id, name, items: sectionItems }))
}

/**
 * One dish at one outlet, as a customer is shown it — the storefront's menu and
 * the meal detail read both come through here, so the two can never disagree.
 */
function presentItem(
  item   : MenuItemRow,
  meal   : { id: string; isAvailable: boolean; priceMinorOverride: number | null },
  context: ItemContext,
): StorefrontMenuItem {
  /*
   * The meals evaluator's one composition — the outlet's price when it set one,
   * then the single best percentage offer applying here now, under the ceiling.
   * The merchant's preview of this same dish at this same outlet runs exactly
   * this, so the two cannot disagree.
   */
  const { priceMinor, wasPriceMinor, offer } = priceAtOutlet({
    menuItemId        : item.id,
    basePriceMinor    : item.basePriceMinor,
    priceMinorOverride: meal.priceMinorOverride,
    outlet            : context.clock,
    offers            : context.liveOffers,
    merchantIsLive      : true,
    now               : context.now,
    currency          : context.currency,
  })

  // Processed public masters at stable URLs — never a signed link to the
  // merchant's original, and identical on every render, so next/image and the
  // CDN can actually cache them.
  const images = item.images
    .map((image) => presentMealImage(image))
    .filter((image): image is NonNullable<typeof image> => image !== null)

  const available = meal.isAvailable
  return {
    id          : item.id,
    mealId      : meal.id,
    name        : item.name,
    description : item.description,
    portionSize : item.portionSize,
    image       : images[0] ?? null,
    images,
    prepTimeMinutes: item.prepTimeMinutes,
    cuisines    : item.cuisines.map((c) => c.cuisine),
    dietaryTags : item.dietaryTags.map((d) => d.dietaryTag),
    priceMinor,
    // Only present when an offer is actually applying — this is the
    // struck-through figure, and showing one without a live offer would claim a
    // saving the customer is not getting.
    wasPriceMinor,
    offer,
    price       : breakdownFor(priceMinor, item.taxCategoryId, context.taxProfile),
    isAvailable : available && context.isOpenNow,
    unavailableReason: !available
      ? "OUT_OF_STOCK"
      : !context.isOpenNow ? "OUTLET_CLOSED" : null,
    modifierGroups: presentGroups(item.modifierGroups),
  }
}

/**
 * What a customer chooses on this dish.
 *
 * A FLAGGED or rejected group is dropped entirely rather than shown, the same
 * visibility rule dishes follow — and a dish whose group is flagged is already
 * flagged itself (recomputeModifierFlagsForItems does that), so in practice the
 * dish will not be here either. This is the belt to that braces.
 *
 * `isRequired` is DERIVED from minSelect and never read from a column, because
 * there isn't one — a stored flag could disagree with the rule it describes.
 */
function presentGroups(links: MenuItemRow["modifierGroups"]): StorefrontModifierGroup[] {
  return links
    .filter((link) => link.group.deletedAt === null)
    .filter((link) =>
      link.group.reviewStatus === "AUTO_APPROVED" || link.group.reviewStatus === "MANUALLY_APPROVED")
    .map((link) => ({
      id         : link.group.id,
      name       : link.group.name,
      description: link.group.description,
      minSelect  : link.group.minSelect,
      maxSelect  : link.group.maxSelect,
      isRequired : isGroupRequired(link.group),
      // An unavailable option is SHOWN and marked, not hidden — a customer
      // looking for the large size should see it is sold out rather than
      // wonder whether it ever existed.
      options    : link.group.options.map((option) => ({
        id             : option.id,
        name           : option.name,
        priceDeltaMinor: option.priceDeltaMinor,
        isAvailable    : option.isAvailable,
      })),
    }))
}

function slowestPrep(items: ReadonlyArray<{ prepTimeMinutes: number | null }>): number | null {
  let slowest: number | null = null
  for (const item of items) {
    if (item.prepTimeMinutes != null && (slowest === null || item.prepTimeMinutes > slowest)) {
      slowest = item.prepTimeMinutes
    }
  }
  return slowest
}

/** Exported for the cart, which needs the same outlet resolution and must not
 *  reimplement it — a cart priced against an outlet the storefront would 404
 *  is exactly the drift this avoids. */
export async function assertSellableOutlet(outletId: string, now: Date = new Date()): Promise<{
  outlet: {
    id: string; merchantId: string
    countryId: string
    deliveryFeeMinor: number | null; minimumOrderMinor: number | null
  }
  /** Where the outlet trades: its clock. */
  market: MarketRef
  isOpenNow: boolean
}> {
  const offer = await offeredOutlet(outletId, now)
  const outlet = offer && await prisma.outlet.findUnique({
    where : { id: offer.id },
    select: {
      id: true, merchantId: true, deliveryFeeMinor: true, minimumOrderMinor: true,
      merchant: { select: { countryId: true } },
    },
  })
  if (!offer || !outlet) throw new ApiError(HttpStatus.NOT_FOUND, "Restaurant not found.", "OUTLET_NOT_FOUND")

  return {
    outlet: {
      id       : outlet.id,
      merchantId : outlet.merchantId,
      countryId: outlet.merchant.countryId,
      deliveryFeeMinor : outlet.deliveryFeeMinor,
      minimumOrderMinor: outlet.minimumOrderMinor,
    },
    market   : offer.market,
    isOpenNow: offer.acceptingOrders,
  }
}

/** The market an outlet trades in, as the customer contract names it. */
function marketCity(m: MarketRef): { id: string; name: string; slug: string; timezone: string } {
  return { id: m.id, name: m.name, slug: m.slug, timezone: m.timezone }
}
