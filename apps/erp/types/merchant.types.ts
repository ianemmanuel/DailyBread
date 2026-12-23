// Frontend-local types for the merchants module.
// These mirror the actual backend response shapes (Prisma-relation
// `include`s, not the aspirational packages/types domain model) — they
// live here because they're response DTOs specific to how this frontend's
// list/detail endpoints are actually queried, not shared domain concepts.
// Status/enum values and request contracts that genuinely are shared
// (MerchantApplicationStatus, DocumentStatus, AdminActionReason, reject and
// needs-revision requests) come from @repo/types/admin-app instead.

import type { MerchantApplicationStatus } from "@repo/types/admin-app"
import type { ReviewedRecord, RiskLevel, ReviewCapabilities } from "./review.types"

export interface MerchantApplicationListItem {
  id                  : string
  legalBusinessName   : string | null
  businessEmail       : string | null
  ownerFirstName      : string | null
  ownerLastName       : string | null
  status              : MerchantApplicationStatus
  submittedAt         : string | null
  createdAt           : string
  revisionCount       : number
  countryId           : string
  country?            : { id: string; name: string; code: string }
  merchantType?       : { id: string; name: string }
  assignedReviewerId  : string | null
  assignedReviewerName: string | null
  escalatedByAdminId  : string | null
  riskLevel           : RiskLevel
  _count?             : { documents: number }
}

// GET /admin/v1/merchants/applications/:id (Go): the application, its
// documents and its review case.
export interface ApplicationDetail extends ReviewedRecord {
  id                   : string
  legalBusinessName    : string | null
  businessEmail        : string | null
  businessPhone        : string | null
  ownerFirstName       : string | null
  ownerLastName        : string | null
  ownerEmail           : string | null
  ownerPhone           : string | null
  registrationNumber   : string | null
  taxId                : string | null
  businessAddress      : string | null
  addressLine2         : string | null
  postalCode           : string | null
  status               : MerchantApplicationStatus
  submittedAt          : string | null
  revisionCount        : number
  termsVersion         : string | null
  termsAcceptedAt      : string | null
  /** The earlier application of the same login, and the appeal that let it start again. */
  previousApplicationId: string | null
  appealId             : string | null
  country              : { id: string; name: string; code: string } | null
  merchantType         : { id: string; name: string } | null
}

export interface EligibleReviewer {
  id       : string
  firstName: string
  lastName : string
  email    : string
}

export interface ApplicationListResult {
  applications : MerchantApplicationListItem[]
  total        : number
  page         : number
  pageSize     : number
  totalPages   : number
}

export interface MerchantAccountListItem {
  id                : string
  legalBusinessName : string
  businessEmail     : string
  status            : string
  countryId         : string
  country?          : { id: string; name: string; code: string }
  merchantType?       : { id: string; name: string }
  user?             : { isBanned: boolean } | null
  createdAt         : string
  suspendedAt?      : string | null
  _count?           : { outlets: number }
}

export interface MerchantListResult {
  accounts   : MerchantAccountListItem[]
  total      : number
  page       : number
  pageSize   : number
  totalPages : number
}


export interface MerchantMetrics {
  totalMerchants: number
  activeMerchants: number
  suspendedMerchants: number
  bannedMerchants: number

  draftApplications: number
  submittedApplications: number
  underReviewApplications: number
  approvedApplications: number
  rejectedApplications: number

  merchantsByType: {
    type: string
    count: number
  }[]
}

// Documents, compliance and inspections: the Go backend's contract, declared
// once in @repo/types.
export type {
  ComplianceSeverity, ComplianceIssueItem, ComplianceOverviewResult, ComplianceGroupsResult, MerchantComplianceDetail, ClaimAllComplianceResult,
  AdminComplianceState, DocumentQueueResult,
  OutletInspectionPolicy, OutletInspectionStatus, AdminOutletInspectionRow, OutletInspectionListResult, OutletInspectionDetail,
} from "@repo/types/admin-app"

/** GET merchants/accounts/:id/operations (Express, Finance): a merchant's payout accounts. */
export interface MerchantFinanceOperations {
  payoutAccounts         : MerchantPayoutAccount[]
  hasMissingPayoutAccount: boolean
}

export type PayoutVerificationStatus = "PENDING" | "VERIFIED" | "FAILED" | "REQUIRES_REVIEW"

// CLAUDE.md #7 — sensitive banking identifiers are encrypted at rest; the
// API returns masked "••••1234" forms only.
export interface PayoutMaskedDetails {
  bankCode?     : string
  accountNumber?: string
  swiftCode?    : string
  iban?         : string
  routingNumber?: string
  mobileNumber? : string
}

export type PayoutRiskFlag = "NAME_MISMATCH" | "ADD_VELOCITY" | "DUPLICATE_IDENTIFIER"

export type PayoutHoldStatus = "NONE" | "HELD"

export interface MerchantPayoutAccount {
  id                : string
  isDefault         : boolean
  isActive          : boolean
  accountHolderName : string | null
  bankName          : string | null
  branchName        : string | null
  mobileNetwork     : string | null
  paypalEmail       : string | null
  stripeAccountId   : string | null
  masked            : PayoutMaskedDetails | null
  // present only for a viewer holding MERCHANTS_PAYOUT_ACCOUNTS_MANAGE
  riskFlags?        : PayoutRiskFlag[]
  nameMatchScore?   : number | null
  verificationStatus: PayoutVerificationStatus
  verificationMethod: string | null
  failureReason     : string | null
  verifiedAt        : string | null
  createdAt         : string
  // Roadmap VM-P2-02 (CLAUDE.md) — count of other merchants (same country)
  // with a payout account sharing this account/mobile number. 0 = none.
  // Only ever non-zero for a viewer holding MERCHANTS_PAYOUT_ACCOUNTS_MANAGE.
  duplicateElsewhere: number
  countryPaymentMethod: {
    paymentMethod: { name: string; type: string; code: string }
  }
}

export interface CommissionRateHistoryEntry {
  id                 : string
  /** BASIS POINTS — 1500 is 15%. Formatted for display, never shown raw. */
  previousRateBps    : number | null
  newRateBps         : number
  reason             : string | null
  changedByAdminId   : string
  changedByAdminName : string | null
  createdAt          : string
}

export type AppealSubjectType = "APPLICATION_REJECTION" | "ACCOUNT_SUSPENSION" | "ACCOUNT_BAN"
export type AppealStatus      = "OPEN" | "UNDER_REVIEW" | "ESCALATED" | "UPHELD" | "OVERTURNED"

export interface MerchantAppeal {
  id                  : string
  applicationId       : string | null
  merchantId            : string | null
  subjectType         : AppealSubjectType
  subjectName         : string
  countryId           : string | null
  reason              : string
  status              : AppealStatus
  assignedReviewerId  : string | null
  assignedReviewerName: string | null
  assignedAt          : string | null
  // Claim/escalate workflow (2026-08-28 rework) — same shape as
  // MerchantComplianceCase's equivalent fields.
  escalatedByAdminId   : string | null
  escalatedByAdminName : string | null
  escalatedAt          : string | null
  escalationReason     : string | null
  claimedFromEscalation: boolean
  resolvedAt          : string | null
  resolvedByAdminId   : string | null
  resolvedByAdminName : string | null
  resolutionNote      : string | null
  createdByAdminId    : string
  createdByAdminName  : string | null
  /** Null when nobody is on record as having taken the appealed decision. */
  originalDecisionByAdminId  : string | null
  originalDecisionByAdminName: string | null
  sameReviewerJustification  : string | null
  createdAt           : string
  updatedAt           : string
  /** What the viewer may do now, decided by the backend. */
  capabilities        : Pick<ReviewCapabilities, "canClaim" | "canEscalate" | "canReassign"> & {
    canResolve        : boolean
    /** The viewer took the appealed decision, or nobody knows who did: resolving it needs a justification. */
    needsJustification: boolean
    canOverturn       : boolean
  }
}

export interface MerchantAppealListResult {
  appeals   : MerchantAppeal[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

//* Public-profile moderation queue — mirrors OutletReviewStatus's
//* AUTO_APPROVED/FLAGGED/MANUALLY_APPROVED/MANUALLY_REJECTED convention.
export type ProfileReviewStatus = "AUTO_APPROVED" | "FLAGGED" | "MANUALLY_APPROVED" | "MANUALLY_REJECTED"

export interface ProfileFlagDetail {
  field : string
  reason: "INAPPROPRIATE_CONTENT" | "POSSIBLE_IMPERSONATION" | "DUPLICATE_DISPLAY_NAME"
  match?: string
}

export interface MerchantProfileAdmin {
  id                : string
  merchantAccountId   : string
  displayName       : string
  tagline           : string | null
  description       : string | null
  logoUrl           : string | null
  isPublished       : boolean
  reviewStatus      : ProfileReviewStatus
  flagReasons       : string[]
  flagDetails       : ProfileFlagDetail[] | null
  flaggedAt         : string | null
  reviewedAt        : string | null
  reviewedByAdminId : string | null
  rejectionReason   : string | null
  createdAt         : string
  updatedAt         : string
  merchant: { id: string; legalBusinessName: string; countryId: string }
}

/** The moderation detail page's read — every field a customer would see, plus
 *  signed media URLs and the resolved reviewer. See getMerchantProfileForAdmin. */
export interface MerchantProfileAdminDetail extends MerchantProfileAdmin {
  story         : string | null
  coverImageUrl : string | null
  publicEmail   : string | null
  publicPhone   : string | null
  website       : string | null
  socialLinks   : Record<string, string> | null
  publishedAt   : string | null
  staleNotifiedAt: string | null
  cuisines      : { id: string; name: string; status: string }[]
  dietaryTags   : { id: string; name: string; status: string }[]
  reviewedBy    : { name: string; email: string } | null
}

export interface MerchantProfileListResult {
  profiles: MerchantProfileAdmin[]
  counts: { flagged: number; autoApproved: number; manuallyApproved: number; manuallyRejected: number }
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

//* Admin-side outlet moderation queue. reviewStatus mirrors
//* ProfileReviewStatus's convention; `status` is the lifecycle.
export type OutletReviewStatus = "AUTO_APPROVED" | "FLAGGED" | "MANUALLY_APPROVED" | "MANUALLY_REJECTED"
export type OutletClearanceStatus = "PENDING_DOCUMENTS" | "CLEARED"
export type {
  MerchantGoLiveStatus, MerchantGoLiveBlocker,
  OutletGoLiveStatus, OutletGoLiveBlocker,
  OutletMealPlanBlocker, OutletMealPlanReadiness,
} from "@repo/types/admin-app"

export interface AdminOutlet {
  id                    : string
  merchantId              : string
  name                  : string
  addressLine1          : string
  cityId                : string
  city                  : { id: string; name: string } | null
  latitude              : number
  longitude             : number
  reviewStatus          : OutletReviewStatus
  clearanceStatus       : OutletClearanceStatus
  flagReasons           : string[]
  flaggedAt             : string | null
  reviewedAt            : string | null
  adminReviewedBy       : string | null
  rejectionReason       : string | null
  /** The lifecycle (the Go backend's, merchant PLAN 1.8). */
  status                : "PENDING_ACTIVATION" | "ACTIVE" | "SUSPENDED" | "DECOMMISSIONED"
  /** Suspended, and Compliance is one of those holding it (a document lapsed or is missing). */
  suspendedByCompliance : boolean
  decommissionedAt?     : string | null
  decommissionReason?   : string | null
  adminSuspendedAt      : string | null
  adminSuspendUntil     : string | null
  adminSuspensionReason : string | null
  adminBannedAt         : string | null
  adminBanReason        : string | null
  merchantDisabledAt      : string | null
  isTemporarilyClosed   : boolean
  isMainOutlet          : boolean
  createdAt             : string
  merchant: { id: string; legalBusinessName: string; countryId: string }
  /** Present on the single-outlet detail response (getOutletForAdmin). */
  goLiveStatus?         : import("@repo/types/admin-app").OutletGoLiveStatus
  mealPlanReadiness?    : import("@repo/types/admin-app").OutletMealPlanReadiness
}

export interface AdminOutletListResult {
  outlets: AdminOutlet[]
  counts: { flagged: number; suspended: number; complianceSuspended: number; banned: number; pendingDocs: number }
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

export interface LatestMerchantApplication {
  id: string
  legalBusinessName: string
  merchantType: { id: string; name: string }
  // Plain literal union, not the MerchantApplicationStatus enum — this feeds
  // components/countries/detail/merchant/StatusBadge, which also renders
  // merchant-account statuses (ACTIVE/SUSPENDED/BANNED) that aren't part of
  // the application status enum at all.
  status:
    | "DRAFT"
    | "SUBMITTED"
    | "UNDER_REVIEW"
    | "NEEDS_REVISION"
    | "APPROVED"
    | "REJECTED"
  submittedAt: string | null
}