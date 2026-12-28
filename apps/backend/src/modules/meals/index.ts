/**
 * Meals module — what is left in Express of the dish catalogue.
 *
 * The CATALOGUE is the Go backend's: items, photographs, menus, sections, groups,
 * add-ons, what each outlet sells, and all of its moderation
 * (the Go repository: docs/catalogue.md). Nothing here writes its tables
 * (catalogue-writes.guard.test.ts). What this module still owns:
 *
 *   - how a CUSTOMER reads the catalogue: which dishes are visible, which
 *     choices they carry, and what they cost with an offer;
 *   - the ERP's reason library as it applies to meals.
 *
 * Imports nothing from merchant, customer or geography. Merchant, admin and
 * customer consume it; it never consumes them. The only admin imports are the
 * shared ones every domain module uses — requirePermission, the country scope
 * resolver and the reason rules.
 */

export { createMenuPricingRouter } from "./routes/merchant.routes"
export { type OfferPreview } from "./controllers/meals.merchant.controller"
export { default as mealsAdminRouter } from "./routes/admin.routes"

/*
 * The PUBLIC surface for other modules: resolution only, never authoring.
 *
 * `SELLABLE_*_WHERE` are the dish half of marketplace visibility — every
 * customer read embeds them rather than restating them. `effectiveListPriceMinor`
 * is the one answer to "what is this dish listed at, at this outlet", and
 * `customerGroups` to "what may a customer choose on it there".
 */
export { SELLABLE_MENU_ITEM_WHERE, SELLABLE_MEAL_WHERE } from "./lib/visibility"
export { effectiveListPriceMinor, isInStock, inStockWhere, OUTLET_PRICE_SELECT, type OutletPriceRule } from "./lib/menu.rules"
export { CUSTOMER_GROUPS_SELECT, customerGroups, canBeChosen, type CustomerGroup, type SoldOutHere } from "./lib/choices"
export { loadSoldOutHere, loadShortGroups } from "./services/outletSoldOut.service"
/* A dish's photographs as any reader receives them: the select that fetches
 * the processed masters, and the one place a master becomes a stable public
 * URL. Readers never see an original's key. */
export { IMAGE_SELECT as MEAL_IMAGE_SELECT, presentMealImage } from "./services/images.service"
/* Which offer prices a dish, at an outlet, at a moment — the one evaluator the
 * storefront, the cart, the merchant preview and the admin all use. Pure: offers
 * are authored by the merchant module and handed in. */
export {
  OFFER_SELECT, offerAppliesNow, offerAppliesAtAnyOutlet, offerCoversItem, effectivePercentBps,
  bestPercentageOffer, bestOrderOffer, bestOfferForItem, sortOffersStable,
  offerLabel, toDiscountOffer, formatMinor, priceAtOutlet,
  type OfferRow, type OutletClock, type OutletPrice, type MerchantOffers,
} from "./lib/pricing/offers"
export { loadOutletClocks } from "./services/outletClocks.service"
/* Read-only: whether a country-scoped admin has catalogue content waiting on review, for
 * the admin session's sidebar dot. Not authoring. */
export { hasFlaggedMealsForCountries } from "./services/pendingReview.service"
