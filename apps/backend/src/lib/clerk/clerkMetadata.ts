import { createClerkClient } from "@clerk/backend"

import { env } from "@/env"

/*
 * Only merchant has a Clerk backend client here; admin's moved with admin
 * identity to the Go backend (8F-2), courier stays JWKS-verify-only by design
 * (see env.ts), and nothing acts on a customer at Clerk: suspending one is
 * DailyBread's own status (Go backend, docs/customer/customer.md). Narrowing the
 * type here means calling getClerkClient("courier") is a compile error, not a
 * "missing env var" surprise at runtime.
 */
type ClientAppType = "merchant"

const _clerkClients = new Map<ClientAppType, ReturnType<typeof createClerkClient>>()

function getClerkClient(app: ClientAppType) {
  if (_clerkClients.has(app)) return _clerkClients.get(app)!

  const secretKey = env.CLERK_MERCHANT_SECRET_KEY

  // apiUrl: undefined keeps the SDK default (real Clerk); only the dual-run
  // harness sets CLERK_API_URL (env.ts).
  const client = createClerkClient({ secretKey, apiUrl: env.CLERK_API_URL })
  _clerkClients.set(app, client)
  return client
}

//* Merchant-specific metadata

export class ClerkMerchantStateService {
  private static get client() {
    return getClerkClient("merchant")
  }

  // Application status is deliberately NOT mirrored into Clerk metadata: no
  // client read it, nothing updated it on approval or rejection, and Postgres
  // is the only answer to "where is this application" (GET /merchant/v1/application).

  /**
   * Bans the user — Clerk revokes all their active sessions as a
   * side effect and blocks future sign-in. Used by admin's banMerchant.
   * Propagates errors rather than swallowing them; the caller decides
   * how to handle a Clerk failure (banMerchant treats it as best-effort
   * once the DB-level ban has already succeeded).
   */
  static async banUser(clerkUserId: string) {
    return this.client.users.banUser(clerkUserId)
  }

  /** Reverses banUser. Used by admin's unbanMerchant. */
  static async unbanUser(clerkUserId: string) {
    return this.client.users.unbanUser(clerkUserId)
  }
}
