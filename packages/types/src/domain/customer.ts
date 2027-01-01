/*
 * The customer-facing wire contract.
 *
 * Every date is an ISO string, never a Date — same rule as the merchant session
 * types. Every money figure is integer MINOR UNITS and carries its currency
 * alongside, because this app spans markets whose currencies have different
 * scales (KES/USD 2, UGX/JPY 0, KWD 3) and a bare number is unreadable without
 * one.
 */

import type { ConsumerStatus, ServiceabilityStatus, DiscoverySort } from "../enums/customer"
import type { MenuItemUnavailableReason, QuoteProblemCode, QuoteReview } from "../enums/customer"

// ─── Identity ────────────────────────────────────────────────────────────────

export interface CustomerAccount {
  id       : string
  email    : string
  /** DailyBread's own names. Either may be missing, and neither is required. */
  firstName: string | null
  lastName : string | null
  /** A name from before there were two, as it was given. Read only: it is what
   *  to show until the customer completes the two. */
  fullName : string | null
  /** With its country code (E.164). Contact information: nobody has verified it. */
  phone    : string | null
  status   : ConsumerStatus
  /** The version PATCH /me expects back. */
  updatedAt: string
}

/** PATCH /customer/v1/me (Go backend). What is left out stays; null or "" clears. */
export interface UpdateCustomerProfile {
  firstName?: string | null
  lastName? : string | null
  phone?    : string | null
  expectedUpdatedAt: string
}

export interface CustomerSessionData {
  customer : CustomerAccount
  addresses: CustomerAddress[]
  /** "Your cities": every listed market the customer chose or holds an
   *  address in. The default market first, then most recently selected. */
  markets  : CustomerMarket[]
  /** Where signing in lands: a market slug (`/city/[slug]`). Explicit
   *  choice, else the most recently selected market, else the newest
   *  address's market. Null for a brand-new customer. */
  defaultMarketSlug: string | null
  /** The DEFAULT MARKET's default address. Anything scoped to one market must
   *  read that market's `defaultAddressId` instead. */
  defaultAddressId: string | null
}

/**
 * One of the customer's markets ("Your cities" in the app), with its defaults
 * already resolved by the backend. The frontend never
 * re-derives any of it. A market is a listed MarketplaceArea (Go ADR-0003
 * decision 1), never a City: `slug` is the `/city/[slug]` segment and the key
 * of the delivery cookie.
 */
export interface CustomerMarket {
  marketplaceAreaId: string
  slug             : string
  /** The market's public name. */
  name             : string
  countryId        : string
  /** The customer's default market — exactly one market has it whenever the
   *  list is non-empty. */
  isDefault        : boolean
  /** They chose it themselves ("Add to your cities", "Make default city"). False:
   *  it is listed only because they have an address in it, and goes with the last. */
  isChosen         : boolean
  /** This market's default delivery address, validated against where each
   *  pin is placed today. Null only when the market holds no address. */
  defaultAddressId : string | null
  addressCount     : number
  /** When the customer last chose this market or saved an address in it. */
  lastSelectedAt   : string | null
}

/** PUT /customer/v1/markets/{slug}: an explicit choice, never a page being looked at.
 *  DELETE on the same path takes it back (409 MARKET_HAS_ADDRESSES while an address is
 *  saved there). Both answer CustomerMarketsResult. */
export interface SelectCustomerMarketRequest {
  /** Also make this the default market. Never implied by selecting. */
  isDefault?: boolean
}

export interface CustomerMarketsResult {
  markets          : CustomerMarket[]
  defaultMarketSlug: string | null
}

// ─── Addresses ───────────────────────────────────────────────────────────────

/**
 * The listed market (MarketplaceArea) Geography places a saved pin in: the
 * market whose default address this address can be. Null when the pin is in
 * no listed market.
 */
export interface CustomerAddressMarket {
  id  : string
  slug: string
  name: string
}

export interface CustomerAddress {
  id          : string
  label       : string | null
  addressLine1: string
  addressLine2: string | null
  /** As the customer typed it, for printing. It decides nothing: the market
   *  is `serviceability.marketName`, resolved from the pin. */
  city        : string
  postalCode  : string | null
  /** For whoever delivers. */
  deliveryInstructions: string | null
  /** Derived from the pin by the server, never echoed back from the request. */
  countryId   : string
  latitude    : number
  longitude   : number
  /** The default address FOR THE MARKET (`market`) this pin is placed in.
   *  Defaults are per market — one in Nairobi, another in Mombasa. */
  isDefault   : boolean
  createdAt   : string
  /** The version an edit sends back. */
  updatedAt   : string
  /** Resolved on every READ, never stored: geography changes when an admin
   *  edits an area, a zone or a restriction, so a saved verdict would go
   *  quietly stale. Always present, because an address without a pin can no
   *  longer be saved. */
  serviceability: Serviceability
  /** See CustomerAddressMarket. */
  market        : CustomerAddressMarket | null
}

export interface UpsertCustomerAddressRequest {
  label?       : string | null
  addressLine1 : string
  addressLine2?: string | null
  /** For printing only; it does not decide the address's geography. */
  city         : string
  postalCode?  : string | null
  /** At most 300 characters. */
  deliveryInstructions?: string | null
  /** OPTIONAL, and only ever a cross-check. The server derives the country
   *  from the coordinates; a supplied id that disagrees is rejected. */
  countryId?   : string | null
  latitude     : number
  longitude    : number
  isDefault?   : boolean
}

/** PUT /customer/v1/addresses/{id}: the whole address as it is to be, and the
 *  `updatedAt` it was changed from (409 ADDRESS_CHANGED when that is not the latest). */
export interface UpdateCustomerAddressRequest extends UpsertCustomerAddressRequest {
  expectedUpdatedAt: string
}

// ─── Serviceability ──────────────────────────────────────────────────────────

/**
 * The GEOGRAPHIC context of a point, as Customer Management presents it: which
 * market (MarketplaceArea) and active zone hold it, and Geography's
 * destination policy there (ADR-0003 decision 5), copied, never re-derived.
 *
 * It is not a delivery or order decision. Whether an outlet delivers to the
 * point is that outlet's answer (`deliversHere`, the located feeds); whether
 * an order may be placed is checkout's.
 */
export interface Serviceability {
  /** ELIGIBLE, or Geography's strongest reason, or OUTSIDE_MARKETPLACE_AREA. */
  status           : ServiceabilityStatus
  /** Geography allows ordering to this point. */
  isEligible       : boolean
  /** The market holding the point; null outside every authorized area. */
  marketplaceAreaId: string | null
  /** The market's public name. */
  marketName       : string | null
  /** The public name of the ACTIVE zone holding the point, for orientation. */
  zoneName         : string | null
  /** The market's country. */
  countryId        : string | null
}

/**
 * GET /api/customer/v1/geo/locate (Geography). Where a point falls, for a
 * visitor: the LISTED market and active zone holding it, and Geography's
 * destination policy there. All null where no listed market holds the point.
 * Never an outlet, delivery or order answer.
 */
export interface LocatedPoint {
  market     : { id: string; name: string; slug: string; timezone: string; countryId: string } | null
  zone       : { name: string } | null
  destination: { allowed: boolean; reasons: ServiceabilityStatus[] } | null
}

// ─── Markets ─────────────────────────────────────────────────────────────────

/*
 * Where the platform operates, as a visitor is allowed to see it (Geography,
 * GET /api/customer/v1/geo/markets).
 *
 * Each entry of `cities` is a MARKET — a MarketplaceArea, by its public name
 * and slug — not a municipality. "City" stays the customer-facing word for a
 * market and `/city/[slug]` its URL (Go ADR-0003 §6, decision 1).
 *
 * This is the MARKET dimension — coarse, cacheable, and identical for everyone.
 * It drives merchandising (which promotion, which city page) and the city
 * picker. It is NOT a delivery location: ordering needs a point, because
 * coverage is resolved by point-in-polygon against a city boundary and a city
 * id is not a point.
 */
export interface MarketCity {
  id      : string
  name    : string
  slug    : string
  timezone: string
}

export interface Market {
  countryId  : string
  countryName: string
  countrySlug: string
  countryCode: string
  cities     : MarketCity[]
}

export interface MarketsResult {
  markets: Market[]
}

/**
 * One market (GET /api/customer/v1/geo/markets/{slug}), with the public names
 * of the zones it operates in: active zones with ordering configured.
 *
 * `areas` is NAMES ONLY, and that is a boundary rather than a shortcut. It
 * deliberately carries no zone level, no operational status, no geometry and
 * no delivery mode: a customer needs to know whether we reach them, not how
 * the operation is arranged behind that. Whether a courier or the kitchen
 * itself brings the food is our business, and zone capabilities are internal
 * vocabulary that would also map out where the platform is expanding.
 *
 * An area appears when the zone can be LISTED to customers at all
 * (`canListOnDemand`). A zone that is merely paused stays listed — a pause is
 * temporary and measured in hours, while this list answers the durable
 * question of where we operate. Someone standing inside a paused zone is told
 * so by their own serviceability verdict, which is the right place for it.
 */
export interface CityMarket {
  city   : MarketCity
  country: {
    id  : string
    name: string
    slug: string
    code: string
  }
  areas: string[]
  /** Where to POINT A MAP when this city's location page opens, and nothing
   *  else. See CityViewport. */
  viewport: CityViewport
}

/**
 * A map viewport, and **never a delivery location**.
 *
 * `center` is the city's stored centroid — a vertex average of its boundary,
 * which can land outside a concave city and, in this database, outside every
 * operating zone of a city we plainly serve. It exists so a map opens looking
 * at the right place; the delivery point is whatever the customer then puts
 * their pin on, and it must always be established explicitly.
 *
 * `bounds` is the boundary's bounding box, for fitting the initial view. It is
 * NOT a coverage claim: a bounding box contains land outside the city, and
 * membership is decided by point-in-polygon on the server.
 *
 * Both are null when the city has no boundary drawn — such a city cannot be
 * listed to customers at all, so in practice they are always present here.
 */
export interface CityViewport {
  center: { latitude: number; longitude: number } | null
  bounds: { north: number; south: number; east: number; west: number } | null
}

// ─── Catalog ─────────────────────────────────────────────────────────────────

/** A cuisine as the storefront shows it. A narrow allowlist: no status, no
 *  storage key, no ids of other things — see customer.catalog.service.ts. */
export interface CustomerCuisine {
  id   : string
  slug : string
  name : string
  /** Admin-written copy. Null when the catalogue entry has none yet. */
  description: string | null
  /** Null when no picture has been uploaded yet, or when the public bucket is
   *  unconfigured. The tile renders name-only rather than breaking. */
  image: {
    url        : string
    width      : number | null
    height     : number | null
    blurDataUrl: string | null
    alt        : string | null
  } | null
}

export interface CustomerCuisinesResult {
  cuisines: CustomerCuisine[]
  /** Every matching cuisine, not just this page — so a directory can never
   *  present a truncated list as the whole catalogue. */
  total   : number
  page    : number
  pageSize: number
}

/**
 * One cuisine, for its details page. `countryIds` are the countries OPEN TO
 * CUSTOMERS where it is switched on — the frontend intersects them with the
 * market list to say which cities carry it. Nothing about supply: that is a
 * property of a place and a point, and belongs to the city-scoped reads.
 */
export interface CustomerCuisineDetail {
  cuisine   : CustomerCuisine
  countryIds: string[]
}

// ─── Money ───────────────────────────────────────────────────────────────────

export interface CustomerCurrency {
  code           : string
  symbol         : string
  /** Never assume 2. */
  minorUnitDigits: number
}

/** A price and what it breaks down to. Always computed server-side. */
export interface PriceBreakdown {
  /** What the customer pays for this. */
  grossMinor: number
  /** The part that is tax. Null when the market has configured no rate, which
   *  is different from a market that charges zero. */
  taxMinor  : number | null
  netMinor  : number | null
  taxLabel  : string | null
  taxRate   : string | null
  taxInclusive: boolean
}

// ─── Discovery ───────────────────────────────────────────────────────────────

export interface DeliveryEstimate {
  minMinutes: number
  maxMinutes: number
}

/** One card in the feed. */
export interface DiscoveryOutlet {
  outletId    : string
  merchantId    : string
  name        : string
  /** The storefront's own display name, which is what a customer recognises;
   *  falls back to the outlet name when the merchant has not set one. */
  displayName : string
  tagline     : string | null
  logoUrl     : string | null
  coverUrl    : string | null
  cuisines    : Array<{ id: string; name: string; slug: string }>
  rating      : number
  reviewCount : number
  isFeatured  : boolean
  /** NULL when the answer was computed without a delivery point — city-wide
   *  browsing. Distance and an ETA are functions of coordinates, and inventing
   *  either would be a number we cannot stand behind (principle 11). */
  distanceMeters: number | null
  eta         : DeliveryEstimate | null
  isOpenNow   : boolean
  /** Null means the outlet has not set one, which is not the same as free. */
  deliveryFeeMinor : number | null
  minimumOrderMinor: number | null
  currency    : CustomerCurrency
  /** The best offer running on this outlet right now, for the feed badge.
   *  Null when nothing applies this minute. */
  offer       : DiscoveryOffer | null
  /** True when DailyBread couriers may carry the food to this point; false
   *  when only the merchant may. From this outlet's delivery answer for the
   *  point (Geography's delivery policy: the outlet's own zone decides the
   *  arrangement, decision 5). NULL while browsing city-wide: no point. */
  platformDelivers: boolean | null
}

export interface DiscoveryOffer {
  id        : string
  /** Customer-facing summary — "20% off" or "KSh 200 off over KSh 1,500". */
  label     : string
  percentBps: number | null
}

export interface DiscoveryFilters {
  search?    : string
  cuisineIds?: string[]
  dietaryTagIds?: string[]
  dishTypeIds?: string[]
  openNow?   : boolean
  hasOffer?  : boolean
  freeDelivery?: boolean
  maxDeliveryMinutes?: number
  minRating? : number
  sort?      : DiscoverySort
  page?      : number
  pageSize?  : number
}

export interface DiscoveryResult {
  serviceability: Serviceability
  outlets : DiscoveryOutlet[]
  total   : number
  page    : number
  pageSize: number
  /** The cuisines actually present in this result set, so the filter bar only
   *  ever offers a choice that can match something. */
  availableCuisines: Array<{ id: string; name: string; slug: string; count: number }>
  /** The forms dishes take (a soup, a wrap) that these places sell. */
  availableDishTypes: Array<{ id: string; name: string; slug: string; count: number }>
}

/**
 * The city's inventory, answered WITHOUT a delivery point.
 *
 * "What does DailyBread offer in Nairobi?" — a different question from "what
 * can reach this address", and one a customer is entitled to ask before giving
 * anyone an address. It carries no `serviceability`, because there is no point
 * to resolve: every outlet here is sellable and in a zone that may trade, and
 * whether it can reach a particular door is unknowable and therefore unsaid.
 */
export interface CityDiscoveryResult {
  city    : MarketCity
  outlets : DiscoveryOutlet[]
  total   : number
  page    : number
  pageSize: number
  availableCuisines: Array<{ id: string; name: string; slug: string; count: number }>
  /** The forms dishes take (a soup, a wrap) that these places sell. */
  availableDishTypes: Array<{ id: string; name: string; slug: string; count: number }>
}

// ─── Storefront ──────────────────────────────────────────────────────────────

/*
 * Served by the Go backend (its docs/storefront.md). Times are ISO strings in
 * UTC; show them on the market's clock (`city.timezone`).
 */

/** An allergen the merchant declared. A list that is null was never declared:
 *  never show it as "none". */
export interface MenuAllergen {
  id      : string
  name    : string
  presence: "CONTAINS" | "MAY_CONTAIN"
}

export interface StorefrontOption {
  id             : string
  name           : string
  priceDeltaMinor: number
  isAvailable    : boolean
  /** When it is back by itself; null when nobody said. */
  soldOutUntil   : string | null
  isAddOn        : boolean
  allergens      : MenuAllergen[] | null
}

export interface StorefrontModifierGroup {
  id         : string
  name       : string
  description: string | null
  minSelect  : number
  maxSelect  : number
  /** Derived from minSelect, never stored. */
  isRequired : boolean
  options    : StorefrontOption[]
}

/**
 * A dish photograph as a customer receives it: the processed public master at
 * a STABLE URL (immutable, long-cached — never a signed link), with what a
 * renderer needs to reserve its space and blur it in. The master keeps the
 * photo's own aspect ratio; each surface crops it with CSS.
 */
export interface MenuImage {
  url        : string
  width      : number
  height     : number
  /** ~20px WebP data URI for placeholder="blur". */
  blurDataUrl: string
}

/** One thing that can be picked for a part of a combo. */
export interface StorefrontPartItem {
  id           : string
  name         : string
  description  : string | null
  image        : MenuImage | null
  upchargeMinor: number
  isAvailable  : boolean
  soldOutUntil : string | null
  allergens    : MenuAllergen[] | null
  modifierGroups: StorefrontModifierGroup[]
}

/** A part of a combo: one item is picked for it. */
export interface StorefrontPart {
  id        : string
  name      : string
  isRequired: boolean
  items     : StorefrontPartItem[]
}

/** A published menu. Its name is neutral while it is held for review. */
export interface StorefrontMenu {
  id          : string
  name        : string
  description : string | null
  image       : MenuImage | null
  isServing   : boolean
  servedUntil : string | null
  nextServedAt: string | null
}

export interface StorefrontMenuItem {
  /** The MenuItem — the dish. Kept as `id` for the storefront's existing
   *  consumers; a quote names the `mealId` instead. */
  id          : string
  /** The Meal — this dish AT this outlet, the customer's canonical identity
   *  for it (`GET /meals/:mealId`). */
  mealId      : string
  name        : string
  description : string | null
  portionSize : string | null
  ingredients : string | null
  /** The main image (the merchant's first), or null when the dish has none. */
  image       : MenuImage | null
  /** Every photo, main first. */
  images      : MenuImage[]
  prepTimeMinutes: number | null
  cuisines    : Array<{ id: string; name: string; slug: string }>
  dietaryTags : Array<{ id: string; name: string; slug: string }>
  dishTypes   : Array<{ id: string; name: string; slug: string }>
  allergens   : MenuAllergen[] | null
  /** What this dish costs AT THIS OUTLET, after any outlet override and any
   *  offer currently applying. */
  priceMinor  : number
  /** The pre-discount price, present only when an offer is actually applying —
   *  this is the struck-through figure. */
  wasPriceMinor: number | null
  offer       : DiscoveryOffer | null
  price       : PriceBreakdown
  isAvailable : boolean
  unavailableReason: MenuItemUnavailableReason | null
  /** When it is back by itself; null when nobody said. */
  soldOutUntil  : string | null
  /** When its menus stop serving it, and when they start again. */
  servedUntil   : string | null
  nextServedAt  : string | null
  menuIds       : string[]
  modifierGroups: StorefrontModifierGroup[]
  isCombo       : boolean
  parts         : StorefrontPart[]
}

export interface StorefrontSection {
  id   : string
  name : string
  items: StorefrontMenuItem[]
}

export interface StorefrontHours {
  dayOfWeek: string
  openTime : string
  closeTime: string
  isClosed : boolean
}

export interface Storefront {
  outletId    : string
  merchantId    : string
  name        : string
  displayName : string
  tagline     : string | null
  description : string | null
  logoUrl     : string | null
  coverUrl    : string | null
  addressLine1: string
  neighborhood: string | null
  latitude    : number
  longitude   : number
  phone       : string | null
  rating      : number
  reviewCount : number
  cuisines    : Array<{ id: string; name: string; slug: string }>
  dietaryTags : Array<{ id: string; name: string; slug: string }>
  currency    : CustomerCurrency
  deliveryFeeMinor : number | null
  minimumOrderMinor: number | null
  isOpenNow   : boolean
  /** Whether the outlet can take an order at all right now (Merchant
   *  Management's answer). */
  isAcceptingOrders: boolean
  opensAt     : string | null
  closesAt    : string | null
  /** The time the page was asked about; null for now. */
  fulfilAt    : string | null
  menus       : StorefrontMenu[]
  hours       : StorefrontHours[]
  offers      : DiscoveryOffer[]
  /** Populated only when the request carried a location. */
  distanceMeters: number | null
  eta           : DeliveryEstimate | null
  /** The market this outlet trades in — an outlet id carries no city, so the
   *  client learns it here rather than inferring it from a link. */
  city          : MarketCity
  /** Null when the request carried no location. */
  delivery      : StorefrontDelivery | null
  sections      : StorefrontSection[]
}

/**
 * Whether this outlet delivers to the location the request carried. The
 * verdict is the SAME test the located feeds apply — the outlet's radius,
 * then Geography's delivery policy for the outlet and the point — so a
 * storefront can never claim to deliver somewhere the feed would not list it.
 */
export interface StorefrontDelivery {
  /** The customer's point: its geographic context (see Serviceability). */
  serviceability: Serviceability
  deliversHere  : boolean
}

// ─── Meals ───────────────────────────────────────────────────────────────────

/**
 * The outlet a meal is sold at, as a meal card or detail needs it. The logo is
 * a short-lived signed URL (merchant media lives in the private bucket).
 */
export interface MealOutletRef {
  outletId   : string
  name       : string
  displayName: string
  logoUrl    : string | null
}

/** Only on a LOCATED feed — measured from the customer's point, never
 *  invented for a city-wide list. */
export interface MealDelivery {
  distanceMeters  : number
  eta             : DeliveryEstimate
  deliveryFeeMinor: number | null
}

/**
 * One meal in a discovery feed — a dish AT an outlet (Meal = MenuItem at an
 * Outlet), never a dish in the abstract: price, offer, availability and reach
 * all differ by outlet.
 *
 * Lighter than StorefrontMenuItem on purpose: the main image only, and no tax
 * breakdown or modifiers — those belong to the detail read.
 *
 * Sold-out meals never appear in a feed. `isAvailable` is false only when the
 * outlet is closed right now (`OUTLET_CLOSED`), which a card shows as such.
 */
export interface DiscoveryMeal {
  mealId     : string
  menuItemId : string
  outletId   : string
  name       : string
  description: string | null
  image      : MenuImage | null
  isCombo    : boolean
  cuisines   : Array<{ id: string; name: string; slug: string }>
  dietaryTags: Array<{ id: string; name: string; slug: string }>
  dishTypes  : Array<{ id: string; name: string; slug: string }>
  /** What it costs at this outlet right now — the outlet's price, less the
   *  single best offer applying there. */
  priceMinor   : number
  /** Present only while an offer is applying — the struck-through figure. */
  wasPriceMinor: number | null
  offer        : DiscoveryOffer | null
  currency     : CustomerCurrency
  outlet       : MealOutletRef
  isAvailable      : boolean
  unavailableReason: MenuItemUnavailableReason | null
  delivery         : MealDelivery | null
}

/** A cuisine facet on a MEAL list: `count` is meals, counted by the dish's
 *  own cuisines — the entity the filter matches. */
export interface MealCuisineFacet {
  id   : string
  name : string
  slug : string
  count: number
}

export interface MealDiscoveryFilters {
  search?       : string
  cuisineIds?   : string[]
  dietaryTagIds?: string[]
  dishTypeIds?  : string[]
  hasOffer?     : boolean
  /** Located feed only — every ordering is distance- or ETA-derived. */
  sort?         : DiscoverySort
  page?         : number
  pageSize?     : number
}

/** Meals that can reach a customer's point. */
export interface MealDiscoveryResult {
  serviceability   : Serviceability
  meals            : DiscoveryMeal[]
  total            : number
  page             : number
  pageSize         : number
  availableCuisines: MealCuisineFacet[]
  availableDishTypes: MealCuisineFacet[]
}

/** Meals sold anywhere in a city, answered with no point. */
export interface CityMealDiscoveryResult {
  city             : MarketCity
  meals            : DiscoveryMeal[]
  total            : number
  page             : number
  pageSize         : number
  availableCuisines: MealCuisineFacet[]
  availableDishTypes: MealCuisineFacet[]
}

/**
 * One meal in full — `GET /meals/:mealId`. The storefront's own item
 * presentation (gallery, modifiers, tax breakdown, availability), with the
 * identities spelled out and the outlet and market it belongs to.
 */
export interface MealDetail extends Omit<StorefrontMenuItem, "id" | "mealId"> {
  mealId    : string
  menuItemId: string
  outletId  : string
  /** The time the page was asked about; null for now. */
  fulfilAt  : string | null
  section   : { id: string; name: string } | null
  currency  : CustomerCurrency
  /** The feed's outlet reference plus the neighbourhood the place gives on
   *  its own storefront — public there already, and the only location context
   *  a read with no customer point can honestly offer. */
  outlet    : MealOutletRef & { neighborhood: string | null; opensAt: string | null }
  city      : MarketCity
}

// ─── Selection quote ─────────────────────────────────────────────────────────

/*
 * POST /api/customer/v1/selection-quotes. No price is ever sent: `reviewedKey`,
 * the `key` of the quote the customer agreed to, says which price that was.
 */

export interface QuotePartRequest {
  slotId   : string
  itemId   : string
  choiceIds: string[]
}

export interface QuoteLineRequest {
  /** The mealId. */
  offeringId: string
  quantity  : number
  choiceIds : string[]
  parts     : QuotePartRequest[]
}

export interface SelectionQuoteRequest {
  outletId    : string
  /** Omitted: as soon as it can be made. */
  fulfilAt?   : string
  addressId?  : string
  latitude?   : number
  longitude?  : number
  reviewedKey?: string
  lines       : QuoteLineRequest[]
}

export interface QuoteProblem {
  code      : QuoteProblemCode
  message   : string
  lineIndex : number | null
  offeringId: string | null
  slotId    : string | null
  groupId   : string | null
  choiceId  : string | null
  /** When it goes away by itself; null when nobody knows. */
  nextAt    : string | null
}

export interface QuotedChoice {
  groupId   : string
  groupName : string
  choiceId  : string
  addOnId   : string | null
  name      : string
  priceMinor: number
}

export interface QuotedPart {
  slotId       : string
  slotName     : string
  offeringId   : string
  itemId       : string
  name         : string
  upchargeMinor: number
  choices      : QuotedChoice[]
}

export interface QuotedLine {
  lineIndex    : number
  offeringId   : string
  itemId       : string
  name         : string
  image        : MenuImage | null
  quantity     : number
  listMinor    : number
  choices      : QuotedChoice[]
  parts        : QuotedPart[]
  unitMinor    : number
  subtotalMinor: number
  discountMinor: number
  offer        : DiscoveryOffer | null
  totalMinor   : number
  taxMinor     : number | null
  taxRateBps   : number | null
  taxCategoryId: string | null
}

export interface QuoteTotals {
  subtotalMinor    : number
  discountMinor    : number
  taxMinor         : number | null
  taxLabel         : string | null
  taxInclusive     : boolean
  foodMinor        : number
  deliveryFeeMinor : number | null
  minimumOrderMinor: number | null
  totalMinor       : number
}

export interface SelectionQuote {
  outletId  : string
  merchantId: string
  outletName: string
  currency  : CustomerCurrency
  quotedAt  : string
  fulfilAt  : string | null
  /** Only the lines that can be had; `problems` says what is wrong with the rest. */
  lines     : QuotedLine[]
  totals    : QuoteTotals
  /** Null when no delivery point was sent. */
  delivery  : {
    deliversHere    : boolean
    platformDelivers: boolean
    distanceMeters  : number
    eta             : DeliveryEstimate
  } | null
  problems  : QuoteProblem[]
  key       : string
  review    : QuoteReview
  orderable : boolean
}
