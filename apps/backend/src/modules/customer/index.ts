/**
 * Customer module: the storefront's hero promotion, which is public and the same for
 * everybody (docs/marketing.md).
 *
 * Everything else about customers is the Go backend's: who they are, whether they may
 * use DailyBread, their addresses and the markets they chose (its
 * docs/customer/customer.md), and what they browse and are quoted (docs/storefront.md).
 * Nothing here signs a customer in or writes a customer table
 * (modules/admin/customer-writes.guard.test.ts).
 */

export { default as customerRouter } from "./routes"

