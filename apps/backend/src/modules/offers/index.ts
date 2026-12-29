/**
 * Offers — what is left in Express of deciding whether a discount applies now,
 * for the pages where offers are written: the merchant's and the ERP's. What a
 * customer is shown and quoted is decided by the Go backend, which owns the rules
 * (its internal/modules/promotions); both are held to testdata/cases.json.
 *
 * It reads the catalogue and never writes it (catalogue-writes.guard.test.ts).
 * Moves to Go with the administration of offers.
 */

export { offerAppliesAtAnyOutlet, type OfferRow, type OutletClock } from "./offers"
export { loadOutletClocks } from "./outletClocks.service"
