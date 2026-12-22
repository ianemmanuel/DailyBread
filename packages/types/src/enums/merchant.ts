export enum MerchantStatus {
  ACTIVE    = "ACTIVE",
  SUSPENDED = "SUSPENDED",
  BANNED    = "BANNED",    // terminal (merchant PLAN 1.6)
}

export enum MerchantTypeStatus {
  ACTIVE    = "ACTIVE",
  SUSPENDED = "SUSPENDED",
}

export enum MerchantApplicationStatus {
  DRAFT          = "DRAFT",
  SUBMITTED      = "SUBMITTED",
  UNDER_REVIEW   = "UNDER_REVIEW",
  NEEDS_REVISION = "NEEDS_REVISION",
  APPROVED       = "APPROVED",
  REJECTED       = "REJECTED",
  WITHDRAWN      = "WITHDRAWN",
}

/** An outlet application's status (merchant PLAN 2.5): the same workflow. */
export enum OutletApplicationStatus {
  DRAFT          = "DRAFT",
  SUBMITTED      = "SUBMITTED",
  UNDER_REVIEW   = "UNDER_REVIEW",
  APPROVED       = "APPROVED",
  REJECTED       = "REJECTED",
  NEEDS_REVISION = "NEEDS_REVISION",
  WITHDRAWN      = "WITHDRAWN",
}
