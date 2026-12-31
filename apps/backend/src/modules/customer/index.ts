/**
 * Customer module — the customer's address book and chosen markets.
 *
 * Owns ConsumerAddress and ConsumerMarket until Customer Management Part 2. The
 * account itself (names, phone, suspension, the ERP's customers) is the Go
 * backend's since Part 1 (its docs/customer/customer.md): here it is read, to
 * refuse whoever may not use it, and only `countryId` is written, with a first
 * address (modules/admin/customer-writes.guard.test.ts). It also serves two
 * public lists: cuisines and the hero promotions. It has no admin surface.
 *
 * What customers browse, open and are quoted is the Go backend's storefront
 * (its docs/storefront.md): nothing here says what is sold, whether it can be had
 * or what it costs. Every geographic answer is the Go backend's Geography
 * module's (customer.geography.ts, slice 10).
 */

export { default as customerRouter } from "./routes"

/*
 * The PUBLIC surface for other modules: none beyond the router. No other
 * module reads customer internals; an order, when it exists, will read the
 * consumer through its own relation.
 */
