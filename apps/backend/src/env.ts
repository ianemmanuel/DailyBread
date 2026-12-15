import "dotenv/config"
import { z } from "zod"
import { parseTrustProxy } from "./config/rateLimitKey"


export function isBareOrigin(value: string): boolean {
  try {
    const url = new URL(value)
    return (url.protocol === "https:" || url.protocol === "http:") && url.origin === value
  } catch {
    return false
  }
}

export function canonicalIssuer(value: string): string {
  return value.trim().replace(/\/+$/, "")
}

/** `NAME=` in a .env file is unset, not an empty value to validate. */
const emptyAsUnset = (value: unknown) => (value === "" ? undefined : value)

const issuerUrl = () => z.string().url().transform(canonicalIssuer)

const envSchema = z.object({
  PORT: z.coerce.number().int().positive().default(8000),
  NODE_ENV: z.enum(["development", "production", "test"]).default("development"),

  //* Customer module — JWKS-verify for API auth. The customer signup webhook
  //* (and its Svix secret) is served by the Go backend since the 8E cutover.
  CLERK_CUSTOMER_ISSUER: issuerUrl(),
  CLERK_CUSTOMER_JWKS_URL: z.string().url(),
  //* Needed only to ACT on a customer's identity — suspending one revokes
  //* their sessions at the provider, which a JWKS-verify-only setup cannot do.
  //* Optional so nobody working on another module is blocked by it. `ClerkCustomerStateService`
  //* asserts it on the one path that needs it, so an unset key fails loudly
  //* there instead of silently leaving a suspended customer signed in.
  CLERK_CUSTOMER_SECRET_KEY: z.string().default(""),

  //* Merchant module
  CLERK_MERCHANT_ISSUER: issuerUrl(),
  CLERK_MERCHANT_JWKS_URL: z.string().url(),
  CLERK_MERCHANT_SECRET_KEY: z.string().min(1),
  CLERK_MERCHANT_PUBLISHABLE_KEY: z.string().min(1),

  //* Courier module — JWKS-verify only, no backend client needed
  CLERK_COURIER_ISSUER: issuerUrl(),
  CLERK_COURIER_JWKS_URL: z.string().url(),

  //* Admin module
  CLERK_ADMIN_ISSUER: issuerUrl(),
  CLERK_ADMIN_JWKS_URL: z.string().url(),
  CLERK_ADMIN_PUBLISHABLE_KEY: z.string().min(1),
  // The admin secret key, webhook secret and invite redirect URL are the Go
  // backend's since 8F-2 (admin identity and the admin webhook moved there);
  // Express only verifies admin tokens (issuer + JWKS).
  // Clerk Backend API base URL. HARNESS-ONLY: unset (the default) means the
  // real Clerk (https://api.clerk.com). The Go backend's dual-run harness
  // (backend/cmd/dualrun, 8F plan §3.2) sets it to its recording fake Clerk
  // on 127.0.0.1, so invitations, bans and deletions are answered and
  // compared instead of sent. Refused in production (checked below).
  CLERK_API_URL: z.string().url().optional(),

  //* Object storage (Cloudflare R2)
  R2_ACCOUNT_ID: z.string().min(1),
  R2_ENDPOINT: z.string().url(),
  R2_ACCESS_KEY_ID: z.string().min(1),
  R2_SECRET_ACCESS_KEY: z.string().min(1),
  R2_BUCKET_NAME: z.string().min(1),
  // Empty string is valid here — it means "private bucket, no public base URL"
  R2_PUBLIC_BASE_URL: z.union([z.string().url(), z.literal("")]).default(""),
  R2_UPLOAD_EXPIRY_SECONDS: z.coerce.number().int().positive(),
  R2_VIEW_EXPIRY_SECONDS: z.coerce.number().int().positive(),

  /*
   * PUBLIC object storage — a SECOND, separate bucket.
   *
   * R2 grants public access per BUCKET, never per prefix, and has no
   * per-object public permission. Serving marketing images from a path inside
   * the private bucket above would therefore mean publishing every payout
   * proof and identity document in it. Hence two buckets, two API tokens: a
   * leaked public-bucket token cannot read anything confidential.
   *
   * Every one of these is OPTIONAL and defaults to empty, deliberately: the
   * bucket is provisioned by hand in Cloudflare, and nobody working on an
   * unrelated module should be blocked by env they have no reason to hold.
   * `publicStorage.assertConfigured()` is what fails — loudly, and only on the
   * code path that actually needs it.
   */
  R2_PUBLIC_BUCKET_NAME: z.string().default(""),
  /**
   * The ACCOUNT-level S3 API endpoint, with no path:
   * `https://<accountId>.r2.cloudflarestorage.com` — identical to R2_ENDPOINT,
   * since both buckets live in one account.
   *
   * Cloudflare's bucket Settings page displays the S3 API value WITH the bucket
   * name appended, and copying it verbatim is the natural mistake. The SDK
   * already appends the bucket, so an endpoint carrying one writes every object
   * to `<bucket>/<bucket>/<key>` — uploads appear to succeed and every public
   * URL 404s. Refused here rather than discovered on the first upload.
   */
  R2_PUBLIC_ENDPOINT: z
    .union([z.string().url(), z.literal("")])
    .default("")
    .refine((value) => value === "" || new URL(value).pathname === "/", {
      message:
        "R2_PUBLIC_ENDPOINT must be the account endpoint with NO path or bucket name " +
        "(https://<accountId>.r2.cloudflarestorage.com). The SDK appends the bucket itself.",
    }),
  R2_PUBLIC_ACCESS_KEY_ID: z.string().default(""),
  R2_PUBLIC_SECRET_ACCESS_KEY: z.string().default(""),
  /**
   * The origin the public bucket is SERVED from — the r2.dev subdomain in
   * development (https://pub-<hash>.r2.dev) or a custom domain in production
   * (https://img.dailybread.com).
   *
   * Explicitly NOT the S3 API endpoint. Pasting R2_PUBLIC_ENDPOINT in here is
   * the single easiest mistake to make — the two values sit next to each other
   * in Cloudflare's UI, both are https URLs, and the failure is silent: keys
   * are written correctly, rows look right, and every image 401s in the
   * browser because the S3 endpoint requires a signature. Refused here so it
   * fails at boot with a sentence instead of in production with a broken page.
   */
  R2_PUBLIC_CDN_URL: z
    .union([z.string().url(), z.literal("")])
    .default("")
    .refine((value) => !value.includes(".r2.cloudflarestorage.com"), {
      message:
        "R2_PUBLIC_CDN_URL must be the bucket's PUBLIC origin (the r2.dev subdomain " +
        "or a custom domain), not the S3 API endpoint. The r2.dev URL is on the " +
        "bucket's Settings tab under Public access.",
    }),

  //* Logging — required in production, optional in dev (checked below)
  LOGTAIL_SOURCE_TOKEN: z.string().optional(),

  //* CORS — required in production, falls back to localhost in dev (checked below)
  CORS_ORIGINS: z.string().optional(),

  // Audit deletion safety flag
  AUDIT_DELETION_ENABLED: z
    .enum(["true", "false"])
    .default("false")
    .transform((v) => v === "true"),

  //* Database
  DATABASE_URL: z.string().url(),

  //* Field-level encryption for sensitive payout identifiers (bank account
  //* numbers, IBANs, mobile-money numbers). AES-256-GCM at rest + a keyed
  //* HMAC blind index for duplicate detection. Both are base64-encoded
  //* 32-byte keys. Deliberately optional in dev — field-encryption.ts falls
  //* back to a fixed, clearly-insecure dev key with a logged warning, same
  //* "works without the real thing configured" convention as SMTP. Required
  //* in production (checked below).
  PAYOUT_ENCRYPTION_KEY: z.string().optional(),
  PAYOUT_BLIND_INDEX_KEY: z.string().optional(),

  //* Transactional email (compliance notices, etc.) — deliberately optional.
  //* If SMTP_HOST is unset, sendEmail (lib/email/mailer.ts) logs the
  //* rendered email and no-ops instead of throwing, so local dev/CI never
  //* needs real credentials — same "works without the real thing configured
  //* yet" pattern this codebase already uses for mock revenue figures.
  SMTP_HOST: z.string().optional(),
  SMTP_PORT: z.coerce.number().int().positive().default(587),
  SMTP_USER: z.string().optional(),
  SMTP_PASS: z.string().optional(),
  SMTP_FROM: z.string().email().default("no-reply@dailybread.app"),
  SUPPORT_EMAIL: z.string().email().default("support@dailybread.app"),
  // Used only to build a CTA link in merchant-facing emails — not read by
  // any live redirect logic. Optional since merchant-dashboard isn't part
  // of this pass; falls back to a plain-text mention if unset.
  MERCHANT_DASHBOARD_URL: z.string().url().optional(),
  // Same idea for admin-facing emails (zone-change alerts link to the
  // city geography page). Optional — the email omits the CTA if unset.
  ADMIN_DASHBOARD_URL: z.string().url().optional(),

  /*
   * The customer storefront, and the shared secret for purging its cache.
   *
   * The storefront renders its landing page statically with a timed
   * revalidate; this lets a publish show up at once instead of at the end of
   * that window. Both OPTIONAL and checked together — a deployment with no
   * storefront attached, or a developer working on another module, must not be
   * blocked, and `revalidateStorefront` degrades to a debug log.
   *
   * STOREFRONT_REVALIDATE_SECRET must match the storefront's own copy. The
   * storefront FAILS CLOSED without it, because an unauthenticated purge
   * endpoint is a cheap way to push repeated re-renders onto this API.
   */
  CUSTOMER_APP_URL: z.string().url().optional(),
  STOREFRONT_REVALIDATE_SECRET: z.string().min(32).optional(),

  /*
   * Rate-limit attribution (config/rateLimitKey.ts). Our Next.js apps call
   * this API SERVER-SIDE, so the TCP peer is the Next server, not the
   * visitor. A request carrying this secret in `x-db-internal-key` may name
   * the client it acts for in `x-db-client-ip`; without the secret that
   * header is ignored. Set the SAME value as `BACKEND_INTERNAL_KEY` in the
   * customer app — the only app that makes anonymous calls (the merchant
   * dashboard and the ERP always send a Clerk token, and are keyed by it).
   * Optional: unset, anonymous requests are keyed by connection address, i.e.
   * all of one customer-app server's visitors share one budget.
   */
  INTERNAL_PROXY_SECRET: z.string().min(32).optional(),
  /*
   * The Go backend's internal routes (Go ADR-0003 §6, geography slice 8):
   * Express asks Go for geography decisions (lib/geography/client.ts) while
   * both backends run. GO_INTERNAL_URL is Go's own address, never the gateway
   * (the gateway does not route /internal). INTERNAL_API_SECRET is sent as
   * `X-Internal-Secret` and must equal the Go backend's copy; it must differ
   * from INTERNAL_PROXY_SECRET. Optional while nothing calls the client: with
   * either unset, every call fails with GeographyUnavailableError (fail
   * closed), never an allowed decision.
   */
  GO_INTERNAL_URL: z.preprocess(emptyAsUnset, z.string().url().optional()),
  INTERNAL_API_SECRET: z.preprocess(emptyAsUnset, z.string().min(32).optional()),
  /*
   * Clerk's `azp` check (manual verification checklist): EVERY browser origin
   * a Clerk session for one of our instances can be minted on — the customer
   * app, the merchant dashboard and the ERP, plus any custom/www/preview domain
   * each is served from. `azp` is the Origin of the frontend request that
   * minted the token; a token with no `azp` (e.g. minted by Clerk's Backend
   * API, or a native app) passes, as Clerk documents. The courier instance
   * has no web frontend, so it contributes no origin.
   *
   * REQUIRED when NODE_ENV=production (loadEnv). Each entry must be a bare
   * origin — scheme://host[:port], no path — or startup fails: a stray path
   * would not match any token's azp and would refuse every signed-in user.
   */
  CLERK_AUTHORIZED_PARTIES: z.string().optional().transform((value, ctx) => {
    const entries = (value ?? "").split(",").map((origin) => origin.trim().replace(/\/+$/, "")).filter(Boolean)
    for (const entry of entries) {
      if (!isBareOrigin(entry)) {
        ctx.addIssue({ code: "custom", message: `"${entry}" is not a bare origin (scheme://host[:port], no path)` })
      }
    }
    return entries
  }),
  /*
   * Express `trust proxy` for a load balancer IN FRONT OF THIS API: a hop
   * count ("1") or the proxy's addresses/subnets ("10.0.0.0/8,loopback").
   * Never "true" — that lets any caller pick its own req.ip. Unset = false.
   */
  TRUST_PROXY: z.string().optional().refine((value) => {
    try { parseTrustProxy(value); return true } catch { return false }
  }, "TRUST_PROXY must be a hop count or a list of proxy addresses, never \"true\""),
})

function loadEnv() {
  const parsed = envSchema.safeParse(process.env)

  if (!parsed.success) {
    const issues = parsed.error.issues
      .map((issue) => `  - ${issue.path.join(".")}: ${issue.message}`)
      .join("\n")

    // Logger isn't safe to use yet — it may depend on validated env
    // (e.g. LOGTAIL_SOURCE_TOKEN). console.error is the right tool here.
    console.error(`✗ Invalid environment configuration:\n${issues}`)
    process.exit(1)
  }

  if (parsed.data.NODE_ENV === "production" && !parsed.data.LOGTAIL_SOURCE_TOKEN) {
    console.error("✗ LOGTAIL_SOURCE_TOKEN is required when NODE_ENV=production")
    process.exit(1)
  }

  if (parsed.data.NODE_ENV === "production" && parsed.data.CLERK_AUTHORIZED_PARTIES.length === 0) {
    console.error(
      "✗ CLERK_AUTHORIZED_PARTIES is required when NODE_ENV=production — the comma-separated origins " +
      "of the customer app, merchant dashboard and ERP (Clerk's azp check)",
    )
    process.exit(1)
  }

  if (parsed.data.NODE_ENV === "production" && !parsed.data.CORS_ORIGINS) {
    console.error("✗ CORS_ORIGINS is required when NODE_ENV=production")
    process.exit(1)
  }

  if (parsed.data.NODE_ENV === "production" && parsed.data.CLERK_API_URL) {
    console.error("✗ CLERK_API_URL is a test-harness setting and must not be set when NODE_ENV=production")
    process.exit(1)
  }

  if (parsed.data.NODE_ENV === "production" && (!parsed.data.PAYOUT_ENCRYPTION_KEY || !parsed.data.PAYOUT_BLIND_INDEX_KEY)) {
    console.error("✗ PAYOUT_ENCRYPTION_KEY and PAYOUT_BLIND_INDEX_KEY are required when NODE_ENV=production")
    process.exit(1)
  }

  if (parsed.data.INTERNAL_API_SECRET && parsed.data.INTERNAL_API_SECRET === parsed.data.INTERNAL_PROXY_SECRET) {
    console.error("✗ INTERNAL_API_SECRET must differ from INTERNAL_PROXY_SECRET")
    process.exit(1)
  }

  return parsed.data
}

export const env = loadEnv()
export type Env = typeof env