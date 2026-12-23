
export enum DocumentStatus {
  PENDING    = "PENDING",
  APPROVED   = "APPROVED",
  REJECTED   = "REJECTED",
  EXPIRED    = "EXPIRED",
  SUPERSEDED = "SUPERSEDED",
  WITHDRAWN  = "WITHDRAWN",
  /** Was approved; an admin has since found it is not valid. */
  INVALIDATED = "INVALIDATED",
}

/*
 * Mirrors Prisma's DocumentScope exactly (hand-synced, same convention as
 * every other mirrored enum here).
 *   MERCHANT         — once per merchant account, countrywide
 *   OUTLET         — once per outlet, countrywide
 *   CITY           — tied to one city; uploaded once per merchant per city and
 *                    inherited by that merchant's outlets there
 *   PAYOUT_ACCOUNT — proof of bank-account ownership, once per payout
 *                    account. Only used where a country's
 *                    bankVerificationMode is MANUAL; never part of merchant
 *                    onboarding requirements.
 */
export enum DocumentScope {
  MERCHANT         = "MERCHANT",
  OUTLET         = "OUTLET",
  CITY           = "CITY",
  PAYOUT_ACCOUNT = "PAYOUT_ACCOUNT",
}

export enum DocumentTypeStatus {
  ACTIVE     = "ACTIVE",
  INACTIVE   = "INACTIVE",
  DEPRECATED = "DEPRECATED",
  ARCHIVED   = "ARCHIVED",
}