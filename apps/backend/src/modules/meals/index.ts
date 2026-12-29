/**
 * Meals module — what is left in Express around the catalogue.
 *
 * The CATALOGUE is the Go backend's: items, photographs, menus, sections, groups,
 * add-ons, what each outlet sells, all of its moderation (its docs/catalogue.md),
 * and since menu Part 3 everything a customer reads of it and is quoted (its
 * docs/storefront.md). Nothing here writes its tables
 * (catalogue-writes.guard.test.ts), and nothing here says what a customer sees or
 * pays. What this module still owns:
 *
 *   - the ERP's reason library as it applies to meals;
 *   - whether an offer applies now, for the pages where offers are written.
 *
 * Imports nothing from merchant, customer or geography. Merchant and admin consume
 * it; it never consumes them. The only admin imports are the shared ones every
 * domain module uses — requirePermission, the country scope resolver and the
 * reason rules.
 */

export { default as mealsAdminRouter } from "./routes/admin.routes"
export { offerAppliesAtAnyOutlet, type OfferRow, type OutletClock } from "./lib/pricing/offers"
export { loadOutletClocks } from "./services/outletClocks.service"
/* Read-only: whether a country-scoped admin has catalogue content waiting on review, for
 * the admin session's sidebar dot. Not authoring. */
export { hasFlaggedMealsForCountries } from "./services/pendingReview.service"
