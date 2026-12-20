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
}