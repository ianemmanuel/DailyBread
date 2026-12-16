/**
 * Customer module — the public marketplace surface.
 *
 * Owns: the consumer identity (ConsumerAccount, ConsumerAddress), discovery,
 * the storefront and menu presentation, and cart pricing.
 *
 * Reads from other modules but writes to none of them: menus and outlets belong
 * to the merchant module, tax rates to the tax module, and this module only ever
 * resolves and presents what they own. It has no admin surface of its own.
 *
 * Shipped: Clerk signup sync, the address book, the discovery feed,
 * storefronts and stateless cart pricing. Every geographic answer they use is
 * the Go backend's Geography module's (customer.geography.ts, slice 10).
 *
 * Not yet: orders, checkout, payment, persisted carts, reviews, meal plans,
 * order tracking, redemption of discount caps. Each waits on the order model.
 */

export { default as customerRouter } from "./routes"

/*
 * The PUBLIC surface for other modules: none beyond the router. No other
 * module reads customer internals; an order, when it exists, will read the
 * consumer through its own relation.
 */
