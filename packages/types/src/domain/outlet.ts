/*
 * Outlets as the Go backend's Merchant Management answers them (merchant Part
 * 4), for the ERP and the merchant portal. Whether an outlet may trade, whether
 * it is open and why not are the server's answers with their reasons; a client
 * words the codes and never works one out.
 */
import type { GeographyReasonCode } from "./geography-evaluation"
import type { OutletInspectionPolicy, OutletInspectionStatus } from "./compliance"
import type { ProfileReviewStatus, PayoutVerificationStatus } from "./merchant"

export type OutletLifecycleStatus = "PENDING_ACTIVATION" | "ACTIVE" | "SUSPENDED" | "DECOMMISSIONED"
export type OutletClearanceStatus = "PENDING_DOCUMENTS" | "CLEARED"

//* ─── Trading ────────────────────────────────────────────────────────────────

/** Why an outlet may not trade. Geography's own codes come through as it gave them. */
export type OutletTradingReason =
  | "MERCHANT_NOT_ACTIVE"
  | "PROFILE_MISSING"              // the merchant has no public profile yet
  | "PROFILE_UNDER_REVIEW"
  | "OUTLET_PENDING_ACTIVATION"
  | "OUTLET_SUSPENDED"
  | "OUTLET_SUSPENDED_COMPLIANCE"  // over a document requirement
  | "OUTLET_DECOMMISSIONED"
  | "REVIEW_REJECTED"              // its details were sent back
  | "OUTLET_UNDER_REVIEW"
  | "PENDING_DOCUMENTS"
  | "NOTHING_TO_SELL"
  | GeographyReasonCode

/** Why an outlet that may trade is not open now. */
export type OutletClosedReason = "NO_SCHEDULE" | "OUTSIDE_HOURS" | "FORCED_CLOSED"

/** AUTO follows the hours. PAUSED is a closure from before Part 4 with no end of its own. */
export type OutletAvailabilityMode = "AUTO" | "FORCE_OPEN" | "FORCE_CLOSED" | "PAUSED"

export interface OutletTrading {
  /** It may trade at all. */
  operational    : boolean
  reasons        : OutletTradingReason[]
  /** Operational and open: customers can order now. */
  acceptingOrders: boolean
  open           : boolean
  closedBecause  : OutletClosedReason | null
  mode           : OutletAvailabilityMode
  modeUntil      : string | null
  /** Why it was closed by hand. For its people and DailyBread, never for customers. */
  modeReason     : string | null
  opensAt        : string | null
  closesAt       : string | null
  /** The outlet's clock: its market's. Empty when no market holds it. */
  timezone       : string
}

/** The merchant's open/closed control. */
export interface OutletAvailability extends OutletTrading {
  /** The longest period a merchant may choose; null when none can be chosen. */
  longestOverrideMinutes: number | null
}

/** PUT /merchant/v1/outlets/{id}/availability. Without `until` it lasts to the next scheduled change. */
export interface SetOutletAvailabilityRequest {
  mode   : Exclude<OutletAvailabilityMode, "PAUSED">
  until ?: string
  /** Required to close it, and only then: up to 200 characters. */
  reason?: string
}

//* ─── Hours ──────────────────────────────────────────────────────────────────

/** One weekday, "HH:mm" on the outlet's clock. A close at or before the open is after midnight. */
export interface OperatingDay {
  dayOfWeek: string
  openTime : string
  closeTime: string
  isClosed : boolean
}

export interface OutletOperatingHours {
  inherits    : boolean
  /** The week in force: the outlet's own, or its merchant's default. */
  hours       : OperatingDay[]
  ownHours    : OperatingDay[]
  defaultHours: OperatingDay[]
  timezone    : string
}

/** GET and PUT /merchant/v1/operating-hours: the week outlets follow unless they set their own. */
export interface MerchantOperatingHours { hours: OperatingDay[] }

//* ─── Where it sits ──────────────────────────────────────────────────────────

/** Public names only, and nothing about restrictions. */
export interface OutletPlace {
  area        : { id: string; publicName: string } | null
  zone        : { id: string; publicName: string } | null
  capabilities: {
    ordering        : boolean
    platformDelivery: boolean
    merchantDelivery: boolean
    pickup          : boolean
    mealPlans       : boolean
  }
}

//* ─── Readiness and activation ───────────────────────────────────────────────

/** BLOCKER: it cannot be activated. REVIEW: a person decides. INFO: worth knowing. */
export type OutletReadinessSeverity = "BLOCKER" | "REVIEW" | "INFO"

export type OutletReadinessCode =
  | OutletTradingReason
  | "SCHEDULE_MISSING"
  | "PAYOUT_ACCOUNT_UNVERIFIED"
  | "SUSPENSION_OPEN"
  | "MANUAL_ACTIVATION"
  | OutletInspectionBlocker

export interface OutletReadiness {
  ready     : boolean
  /** It activates by itself as soon as nothing blocks it. */
  automatic : boolean
  activation: "AUTOMATIC" | "MANUAL"
  items     : { code: OutletReadinessCode; severity: OutletReadinessSeverity }[]
  /** The documents that decide its clearance. */
  documents : {
    documentTypeId: string
    name          : string
    status        : "MISSING" | "PENDING_REVIEW" | "APPROVED" | "EXPIRED" | "REJECTED" | "INVALIDATED" | "EXPIRY_MISSING"
  }[]
}

//* ─── Meal plans ─────────────────────────────────────────────────────────────

export type OutletInspectionBlocker =
  | "INSPECTION_REQUIRED" | "INSPECTION_SCHEDULED" | "INSPECTION_IN_PROGRESS" | "INSPECTION_FAILED" | "INSPECTION_EXPIRED"

export type OutletMealPlanBlocker = "NOT_CLEARED_TO_SERVE" | GeographyReasonCode | OutletInspectionBlocker

export interface OutletMealPlans {
  eligible            : boolean
  blockers            : OutletMealPlanBlocker[]
  inspectionPolicy    : OutletInspectionPolicy
  inspectionRequired  : boolean
  inspectionStatus    : OutletInspectionStatus | null
  inspectionValidUntil: string | null
}

//* ─── The outlet ─────────────────────────────────────────────────────────────

export interface OutletRecord {
  id                   : string
  merchantId           : string
  name                 : string
  slug                 : string | null
  avatar               : string | null
  bio                  : string | null
  cityId               : string
  city                 : { id: string; name: string }
  addressLine1         : string
  addressLine2         : string | null
  neighborhood         : string | null
  postalCode           : string | null
  latitude             : number
  longitude            : number
  deliveryRadius       : number | null
  /** MINOR UNITS. Null means not set, which is not the same as zero. */
  deliveryFeeMinor     : number | null
  minimumOrderMinor    : number | null
  phone                : string | null
  email                : string | null
  isMainOutlet         : boolean
  ratings              : number
  totalReviews         : number
  status               : OutletLifecycleStatus
  /** Suspended, and a document requirement is (one of) the reasons. */
  suspendedByCompliance: boolean
  reviewStatus         : ProfileReviewStatus
  clearanceStatus      : OutletClearanceStatus
  flagReasons          : string[]
  flaggedAt            : string | null
  rejectionReason      : string | null
  createdAt            : string
  trading              : OutletTrading
}

/** What one outlet's own page adds. */
export interface OutletRecordDetail {
  place         : OutletPlace
  readiness     : OutletReadiness
  mealPlans     : OutletMealPlans
  operatingHours: OutletOperatingHours
  /** Its merchant's cuisines and those of the dishes it sells. */
  cuisines      : { id: string; slug: string; name: string }[]
}

/** GET /merchant/v1/outlets/{id}. */
export type MerchantOutletDetail = OutletRecord & OutletRecordDetail & { availability: OutletAvailability }

/** GET /merchant/v1/outlets. */
export interface MerchantOutletList { outlets: OutletRecord[]; total: number; page: number; pageSize: number }

export interface AdminOutletRecord extends OutletRecord {
  merchant          : { id: string; legalBusinessName: string; countryId: string }
  suspendedAt       : string | null
  suspendedUntil    : string | null
  suspensionReason  : string | null
  decommissionedAt  : string | null
  decommissionReason: string | null
  activatedAt       : string | null
  /** Nobody activated it: it met every requirement. */
  activatedByItself : boolean
}

/** GET /admin/v1/merchants/outlets/{outletId}. */
export type AdminOutletDetail = AdminOutletRecord & OutletRecordDetail

/** GET /admin/v1/merchants/outlets. */
export interface AdminOutletList {
  outlets   : AdminOutletRecord[]
  counts    : { flagged: number; suspended: number; suspendedByCompliance: number; decommissioned: number; pendingDocuments: number }
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

//* ─── The merchant's setup ───────────────────────────────────────────────────

export type MerchantSetupItem = "VERIFIED_PAYOUT_ACCOUNT" | "PROFILE" | "PROFILE_UNDER_REVIEW" | "OUTLET"

/**
 * How far an ACTIVE merchant is with setting its business up. There is no
 * switch: it sells as soon as one of its outlets may trade (`operational`).
 * `outstanding` is what is left, not always what is in the way.
 */
export interface MerchantSetupStatus {
  hasVerifiedPayoutAccount: boolean
  /** The current payout account's state; "NONE" without one. */
  payoutAccountState      : "NONE" | PayoutVerificationStatus
  hasProfile              : boolean
  isProfileReviewClear    : boolean
  hasActiveOutlet         : boolean
  operational             : boolean
  outstanding             : MerchantSetupItem[]
}

//* ─── The outlet's own profile ───────────────────────────────────────────────

/** What an outlet may say in place of its merchant's public profile. null inherits. */
export interface OutletProfileFields {
  displayName    : string | null
  tagline        : string | null
  description    : string | null
  publicEmail    : string | null
  publicPhone    : string | null
  logoStorageKey : string | null
  coverStorageKey: string | null
}

/** ADD something the merchant's profile lacks, or EXCLUDE something it has. */
export interface OutletProfileChoice { id: string; mode: "ADD" | "EXCLUDE" }

export interface OutletProfileLists { businessCategoryIds: string[]; cuisineIds: string[] }

/** GET and PUT …/outlets/{id}/profile. */
export interface OutletProfile {
  outletId : string
  overrides: OutletProfileFields & { businessCategories: OutletProfileChoice[]; cuisines: OutletProfileChoice[] }
  /** What customers see. */
  effective: OutletProfileFields & OutletProfileLists
  /** The merchant's own. */
  inherited: OutletProfileFields & OutletProfileLists
  source   : Record<keyof OutletProfileFields, "OUTLET" | "MERCHANT">
  /** Category and cuisine names by id. */
  names    : Record<string, string>
  /** Signed image URLs by storage key; one that can't be signed is absent. */
  images   : Record<string, string>
  /** The version a save sends back; null before the outlet has a profile of its own. */
  updatedAt: string | null
}

/** Replaces every override. */
export type SaveOutletProfileRequest = OutletProfile["overrides"] & { updatedAt: string | null }

//* ─── Readiness policies ─────────────────────────────────────────────────────

export type ReadinessLevel = "ADVISORY" | "REVIEW" | "REQUIRED"

/** What a policy states. null leaves it to the broader policies and the default. */
export interface OutletReadinessLevels {
  activation: "AUTOMATIC" | "MANUAL" | null
  finance   : ReadinessLevel | null
  catalogue : ReadinessLevel | null
  inspection: "REQUIRED" | null
}

/**
 * Of every policy that covers an outlet the strictest level stands. Without one
 * a payout account is ADVISORY: being paid and being allowed to trade are
 * separate decisions.
 */
export interface OutletReadinessPolicy extends OutletReadinessLevels {
  id               : string
  countryId        : string
  cityId           : string | null
  merchantTypeId   : string | null
  operatingFormatId: string | null
  reason           : string
  /** The law or regulation behind finance REQUIRED; null for every other level. */
  financeLegalBasis: string | null
  endedAt          : string | null
  createdAt        : string
  updatedAt        : string
}

/** GET /admin/v1/merchants/readiness-policies. */
export interface OutletReadinessPolicyList {
  policies: OutletReadinessPolicy[]
  default : { activation: "AUTOMATIC" | "MANUAL"; finance: ReadinessLevel; catalogue: ReadinessLevel }
}
