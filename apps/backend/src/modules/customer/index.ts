/**
 * Customer module — the customer's own account.
 *
 * Owns: the consumer identity (ConsumerAccount), the address book
 * (ConsumerAddress) and the chosen markets (ConsumerMarket). It also serves two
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
