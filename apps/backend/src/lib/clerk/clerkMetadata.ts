import { createClerkClient } from "@clerk/backend"

import { env } from "@/env"

/*
 * Merchant and customer have a Clerk backend client; admin's moved with
 * admin identity to the Go backend (8F-2), and courier stays
 * JWKS-verify-only by design (see env.ts). Narrowing the type here means
 * calling getClerkClient("courier") is a compile error, not a "missing env
 * var" surprise at runtime.
 *
 * The CUSTOMER client was added for one reason: suspending a customer has to
 * revoke their sessions at the provider. Verifying tokens needs only JWKS, but
 * ACTING on an identity needs a secret key, and a suspension that leaves the
 * person signed in until their token expires is not a suspension.
 */
type ClientAppType = "merchant" | "customer"

const _clerkClients = new Map<ClientAppType, ReturnType<typeof createClerkClient>>()

function getClerkClient(app: ClientAppType) {
  if (_clerkClients.has(app)) return _clerkClients.get(app)!

  const secretKey = app === "merchant" ? env.CLERK_MERCHANT_SECRET_KEY : env.CLERK_CUSTOMER_SECRET_KEY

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

//* Customer-specific identity actions

/**
 * Acting on a CUSTOMER's identity at the provider.
 *
 * Postgres stays the source of truth: `ConsumerStatus` is what every request
 * is checked against, freshly, so a suspension takes effect on the very next
 * call whether or not this succeeds. What the provider adds is session
 * revocation — without it a suspended customer keeps a valid token until it
 * expires, and would keep browsing as though nothing had happened.
 *
 * Unlike the merchant service, this one may be UNCONFIGURED: the
 * customer secret key is optional so nobody is blocked by it. It therefore
 * says so loudly rather than pretending to have worked.
 */
export class ClerkCustomerStateService {
  private static get client() {
    return getClerkClient("customer")
  }

  static get isConfigured(): boolean {
    return env.CLERK_CUSTOMER_SECRET_KEY.length > 0
  }

  /** Throws with the exact cause, so a half-applied suspension is never
   *  reported as a clean one. */
  static assertConfigured(): void {
    if (!this.isConfigured) {
      throw new Error(
        "CLERK_CUSTOMER_SECRET_KEY is not set — a customer's sessions cannot be revoked without it",
      )
    }
  }

  /** Bans at the provider, which also revokes every live session. */
  static async banUser(externalAuthId: string) {
    this.assertConfigured()
    return this.client.users.banUser(externalAuthId)
  }

  static async unbanUser(externalAuthId: string) {
    this.assertConfigured()
    return this.client.users.unbanUser(externalAuthId)
  }
}
