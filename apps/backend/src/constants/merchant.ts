//* Merchant constants
// These are constants related to the merchant module.

export const OUTLET_PROXIMITY_DEGREES = 0.00045

export const MAX_TEMP_CLOSURE_DAYS = 7

// How often the stale-flag sweep runs (in hours).
export const MERCHANT_OPS_CRON_INTERVAL_HOURS = 6

// A merchant public-profile flag sitting unactioned this long gets an
// in-app AdminNotification to MERCHANTS_PROFILES_MODERATE holders,
// country-scoped, once per flag (see MerchantProfile.staleNotifiedAt).
// Reuses the moderate permission itself as the recipient list — unlike
// appeals/compliance, profile moderation is a single-permission, no-
// claim-workflow action (see admin.merchantProfile.service.ts's doc
// comment), so a dedicated RECEIVE_STALE_ALERT permission would be a
// distinction with no workflow behind it.
export const PROFILE_STALE_NOTIFY_HOURS = 24

//* ===================PAYOUT HARDENING (CLAUDE.md #7)===================

// A merchant adding this many payout accounts (active or since-removed) inside
// PAYOUT_ADD_VELOCITY_WINDOW_DAYS trips the ADD_VELOCITY risk flag and the
// account lands in the admin review queue instead of silent PENDING.
// Legitimate churn — fix a typo, switch banks — sits well under this.
export const PAYOUT_ADD_VELOCITY_MAX = 4
export const PAYOUT_ADD_VELOCITY_WINDOW_DAYS = 7

// bestNameMatch score (0..1) below this trips the NAME_MISMATCH risk flag —
// the account-holder name barely resembles the merchant's legal or owner
// name. 0.5 = "shares half its word set" still passes; a wholly different
// name lands ~0.3. Advisory only; an admin still makes the call.
export const PAYOUT_NAME_MATCH_MIN = 0.5