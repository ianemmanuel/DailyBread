import { Webhook } from "svix"
import { Request }  from "express"

// ─── Clerk payload types ──────────────────────────────────────────────────────

export interface ClerkEmailAddress {
  id            : string
  email_address : string
  /** Present on real Clerk payloads; absent on some hand-fired test events, so
   *  it is optional and callers must treat "missing" as "unknown", never as
   *  "verified". */
  verification? : { status?: string | null } | null
}

export interface ClerkUserCreatedData {
  id                        : string
  primary_email_address_id  : string
  email_addresses           : ClerkEmailAddress[]
  first_name                : string | null
  last_name                 : string | null
}

export interface ClerkUserDeletedData {
  id      : string
  deleted : boolean
}

export interface ClerkWebhookEvent {
  type : string
  data : ClerkUserCreatedData & ClerkUserDeletedData
}

// ─── Supported event types ────────────────────────────────────────────────────

export const WEBHOOK_EVENTS = {
  USER_CREATED : "user.created",
  USER_UPDATED : "user.updated",
  USER_DELETED : "user.deleted",
} as const

// ─── Verification ─────────────────────────────────────────────────────────────

/**
 * Verifies a raw Svix webhook request against a known secret.
 * Throws if verification fails — caller must catch.
 */
export function verifyWebhookRequest(req: Request, secret: string): ClerkWebhookEvent {
  const rawBody = req.body as Buffer

  if (!Buffer.isBuffer(rawBody)) {
    throw new Error(
      "Request body is not a Buffer. Ensure express.raw({ type: 'application/json' }) " +
      "is applied BEFORE express.json() for this route."
    )
  }

  const wh = new Webhook(secret)
  return wh.verify(rawBody.toString("utf8"), req.headers as Record<string, string>) as ClerkWebhookEvent
}

/**
 * Extracts the primary email from a Clerk user.created payload.
 * Uses primary_email_address_id to find the correct entry — index 0 is
 * NOT guaranteed to be the primary address. Falls back to the first
 * address on the account if the primary pointer doesn't resolve to one
 * (seen with some social-login signups) — better to sync with *an*
 * email than drop the merchant's signup entirely over a pointer mismatch.
 */
export function extractPrimaryEmail(data: ClerkUserCreatedData): string | null {
  if (!data.email_addresses?.length) return null

  const primary = data.email_addresses.find(
    (e) => e.id === data.primary_email_address_id
  )

  return primary?.email_address ?? data.email_addresses[0]?.email_address ?? null
}

/**
 * Normalizes an email for safe storage and comparison.
 * Prevents case-mismatch issues (John@Acme.com vs john@acme.com).
 */
export function normalizeEmail(email: string): string {
  return email.toLowerCase().trim()
}
/**
 * Whether Clerk considers the primary email proven.
 *
 * Used by the admin webhook, which links an invited admin only on a verified
 * email (S-4). An absent verification block reads as NOT verified: the
 * conservative answer is the only safe one.
 */
export function isPrimaryEmailVerified(data: ClerkUserCreatedData): boolean {
  const primary = data.email_addresses?.find((e) => e.id === data.primary_email_address_id)
  return primary?.verification?.status === "verified"
}
