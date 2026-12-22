import { MerchantStatus, MerchantApplicationStatus, MerchantTypeStatus } from "../enums/merchant"
import { GeoStatus } from "../enums/geography"

import { DocumentStatus, DocumentScope, DocumentTypeStatus } from "../enums/document"
import type { Country } from "./country"
import type { GeographyReasonCode } from "./geography-evaluation"


export interface MerchantUser {
  id       : string
  externalAuthId: string
  email    : string
  isActive : boolean
  isDeleted: boolean
  isBanned : boolean
  banReason: string | null
  bannedAt : string | null
  createdAt: string
  updatedAt: string
}

export interface MerchantType{
  id : string
  name : string
  description : string | null
  status : MerchantTypeStatus
  createdByAdminId : string | null
  deletedAt : string | null
  createdAt : string
  updatedAt : string
}

export interface MerchantTypeCountry {
  id : string
  countryId : string
  merchantTypeId : string
  status : GeoStatus
  createdByAdminId : string | null
  createdAt : string
  updatedAt : string
}

//* ─── Admin: merchant type configuration ──────────────────────────────────────

export interface CreateMerchantTypeRequest {
  name: string
  description?: string
}

export interface UpdateMerchantTypeRequest {
  name?: string
  description?: string
  status?: MerchantTypeStatus
}

export interface AssignMerchantTypeToCountryRequest {
  countryId: string
  merchantTypeId: string
}

export interface MerchantTypeSummary {
  id         : string
  name       : string
  description: string | null
  status     : MerchantTypeStatus
  createdAt  : string
  _count     : { countries: number }
}

export interface MerchantTypeListResult {
  merchantTypes: MerchantTypeSummary[]
  total      : number
  page       : number
  pageSize   : number
  totalPages : number
}

/** Real merchant-account counts for one merchant type, scope-filtered — no revenue (mock, generated on the frontend). */
export interface MerchantTypeStats {
  total    : number
  active   : number
  suspended: number
}

//* ─── Admin: document type configuration ────────────────────────────────────
//* Given country X + merchant type Y, DocumentTypeMerchantType is the join that
//* answers "what documents must this merchant provide" — see
//* merchant.document.service.ts's getAllowedDocumentTypes, the single
//* consumer both the merchant-facing flow and admin-facing config reuse.

export interface DocumentTypeConfig {
  id : string
  name : string
  code : string
  description : string | null
  scope : DocumentScope
  isInheritable : boolean
  countryId : string
  cityId : string | null
  isRequired : boolean
  requiresExpiry : boolean
  expiryWarningDays : number
  instructions : string | null
  sampleUrl : string | null
  status : DocumentTypeStatus
  createdByAdminId : string | null
  createdAt : string
  updatedAt : string
}

export interface DocumentTypeMerchantType {
  id : string
  documentTypeId : string
  merchantTypeId : string
  isRequired : boolean
  createdAt : string
}

export interface CreateDocumentTypeRequest {
  name: string
  code: string
  description?: string
  scope: DocumentScope
  countryId: string
  cityId?: string
  isRequired?: boolean
  requiresExpiry?: boolean
  expiryWarningDays?: number
  instructions?: string
  sampleUrl?: string
}

export interface UpdateDocumentTypeRequest {
  name?: string
  description?: string
  isRequired?: boolean
  requiresExpiry?: boolean
  expiryWarningDays?: number
  instructions?: string
  sampleUrl?: string
  status?: DocumentTypeStatus
}

export interface AssignDocumentTypeToMerchantTypeRequest {
  documentTypeId: string
  merchantTypeId: string
  isRequired?: boolean
}

/*
  * Nullability: everything except id/
  * countryId/merchantTypeId/status/timestamps is nullable, to support
  * progressive saving during onboarding — a DRAFT application can
  * legitimately have most fields still unset.
*/
export interface MerchantApplication {
  id : string
  userId : string | null
  countryId : string
  merchantTypeId : string
  otherMerchantType : string | null
  legalBusinessName : string | null
  registrationNumber: string | null
  taxId : string | null
  businessEmail : string | null
  businessPhone : string | null
  ownerFirstName : string | null
  ownerLastName : string | null
  ownerPhone : string | null
  ownerEmail : string | null
  businessAddress : string | null
  addressLine2 : string | null
  postalCode : string | null
  status : MerchantApplicationStatus
  revisionCount : number
  rejectionReason : string | null
  revisionNotes : string | null
  reasonCode : string | null
  submittedAt : string | null
  reviewedAt : string | null
  approvedAt : string | null
  //* Reviewer ownership — see admin.merchant.service.ts's claimApplication/
  //* reassignApplication. Plain ids, not relations (matches this
  //* codebase's admin-actor-reference convention).
  assignedReviewerId : string | null
  assignedAt : string | null
  reviewedById : string | null
  createdAt : string
  updatedAt : string
}

export interface MerchantApplicationWithDetails extends MerchantApplication {
  merchantType : MerchantType
  documents  : MerchantDocument[]
  //* Scalar country fields only — matches what `include: { country: true }`
  //* actually returns (no cities/_count relations, unlike domain Country's
  //* full shape used elsewhere for the admin-facing entity).
  country    : Pick<Country, "id" | "name" | "code" | "currency" | "currencySymbol" | "phoneCode">
}

export interface MerchantAccount {
  id : string
  userId : string | null
  merchantTypeId : string
  otherMerchantType : string | null
  countryId : string
  applicationId : string
  status : MerchantStatus
  legalBusinessName : string
  businessEmail : string
  businessPhone : string
  companyRegNumber : string | null
  taxRegistrationNumber : string | null
  taxIdType : string | null
  ownerFirstName : string
  ownerLastName : string
  ownerPhone : string | null
  ownerEmail : string | null
  businessAddress : string
  addressLine2 : string | null
  postalCode : string | null
  addressVerified : boolean
  suspensionReason : string | null
  suspendedAt : string | null
  suspensionUntil : string | null
  deactivatedAt : string | null
  deletedAt : string | null
  createdAt : string
  updatedAt : string
}

export interface MerchantAccountWithDetails extends MerchantAccount {
  merchantType : MerchantType
  merchantProfile : MerchantProfile | null
  outlets  : OutletSummary[]
  //* Authoritative merchant-level selling readiness (getMerchantGoLiveStatus).
  //* Surfaced on the admin merchant detail page — never recomputed client-side.
  goLiveStatus? : MerchantGoLiveStatus | null
}

//* Merchant profile

//* Mirrors OutletReviewStatus's AUTO_APPROVED/FLAGGED/MANUALLY_APPROVED/
//* MANUALLY_REJECTED convention exactly — see ProfileReviewStatus in
//* schema.prisma. A profile can only be published while AUTO_APPROVED or
//* MANUALLY_APPROVED — see publishMerchantProfile.
export type ProfileReviewStatus = "AUTO_APPROVED" | "FLAGGED" | "MANUALLY_APPROVED" | "MANUALLY_REJECTED"

export interface ProfileFlagDetail {
  field : string
  reason: "INAPPROPRIATE_CONTENT" | "POSSIBLE_IMPERSONATION" | "DUPLICATE_DISPLAY_NAME"
  match?: string
}

export interface MerchantProfile {
  id : string
  merchantAccountId : string
  displayName : string
  tagline : string | null
  description : string | null
  story : string | null
  //* Short-lived signed R2 URLs, generated per response — never stored, never
  //* stable. What is persisted is the storage key (MerchantProfile.logoStorageKey
  //* etc.); the bucket is private, so these are what a client can actually
  //* render. Null when the merchant has not uploaded one.
  logoUrl : string | null
  coverImageUrl : string | null
  //* The persisted keys, echoed back so an edit form can re-submit exactly what
  //* is already saved without re-uploading. Never renderable on their own.
  logoStorageKey : string | null
  coverStorageKey : string | null
  publicEmail : string | null
  publicPhone : string | null
  website : string | null
  socialLinks : Record<string, string> | null
  primaryCuisineId : string | null
  //* Admin-curated taxonomy the merchant selected from — replaced the old
  //* free-text specialties[] / dietaryOptions[]. See the FOOD TAXONOMY block
  //* in schema.prisma for why.
  cuisines : MerchantFoodTag[]
  dietaryTags : MerchantFoodTag[]
  foundedYear : number | null
  isVerifiedBadge : boolean
  isTopRated : boolean
  isCommunityFavorite : boolean
  isPublished : boolean
  isFeatured : boolean
  totalReviews : number
  averageRating : number
  videoUrls : string[]
  publishedAt : string | null
  //* Profanity/impersonation moderation — see admin.merchantProfile.service.ts
  reviewStatus : ProfileReviewStatus
  flagReasons : string[]
  //* Field-granular breakdown behind flagReasons — which field tripped which
  //* check and the offending token/brand. Null when nothing is flagged.
  flagDetails : ProfileFlagDetail[] | null
  flaggedAt : string | null
  reviewedAt : string | null
  reviewedByAdminId : string | null
  rejectionReason : string | null
  createdAt : string
  updatedAt : string
}

//* Merchant-facing create/edit payload — a full-form save (not a partial
//* PATCH), same "whole profile at once" contract as most public-profile
//* editors. Deliberately excludes every admin/system-owned field above
//* (isVerifiedBadge, isPublished, reviewStatus, etc.).
//* One entry in an admin-curated food-taxonomy catalog, as the merchant sees it.
export interface MerchantFoodTag {
  id         : string
  slug       : string
  name       : string
  description: string | null
}

//* What a merchant may choose from, plus the caps, so the form never has to
//* hardcode a limit the backend owns.
export interface MerchantFoodTagOptions {
  cuisines      : MerchantFoodTag[]
  dietaryTags   : MerchantFoodTag[]
  maxCuisines   : number
  maxDietaryTags: number
}

//* No "gallery" — a merchant photo gallery was removed (2026-09-10): it
//* advertises a physical venue, which a delivery-only marketplace has no
//* reason to publish.
export type ProfileMediaKind = "logo" | "cover"

export interface ProfileMediaPresignRequest {
  kind       : ProfileMediaKind
  contentType: string
  fileSize   : number
}

export interface ProfileMediaPresignResponse {
  uploadUrl : string
  storageKey: string
}

export interface UpsertMerchantProfileRequest {
  displayName      : string
  tagline?         : string | null
  description?     : string | null
  story?           : string | null
  //* Storage keys from the presign step, not URLs — the client uploads to R2
  //* first and submits the key it was given. null clears the image.
  logoStorageKey?     : string | null
  coverStorageKey?    : string | null
  publicEmail?     : string | null
  publicPhone?     : string | null
  website?         : string | null
  socialLinks?     : Record<string, string> | null
  primaryCuisineId?: string | null
  //* Ids from MerchantFoodTagOptions. Anything not enabled in the merchant's own
  //* country is rejected, never silently dropped.
  cuisineIds?      : string[]
  dietaryTagIds?   : string[]
  foundedYear?     : number | null
}

/*
 * Roadmap "Merchant go-live gating" (CLAUDE.md) — a merchant can't go live
 * (publish its profile) without a verified payout account, a profile, and
 * at least one active outlet, following how Uber Eats/Bolt Food gate a new
 * merchant's storefront going live. Computed live, never stored — same
 * "one derived field the frontend switches UI on" convention as
 * MerchantLifecycleState. See getMerchantGoLiveStatus/publishMerchantProfile in
 * merchant.profile.service.ts.
 */
//* Why a merchant can't publish their storefront (go live) yet. Centralised
//* here — the same codes the backend emits and the merchant-dashboard renders,
//* so the two can't drift. Same convention as OutletGoLiveBlocker below:
//* audience-specific wording stays in each consumer, only the codes are shared.
export type MerchantGoLiveBlocker =
  | "VERIFIED_PAYOUT_ACCOUNT"  // no VERIFIED payout account
  | "PROFILE"                  // no public profile created yet
  | "PROFILE_UNDER_REVIEW"     // profile exists but is FLAGGED / MANUALLY_REJECTED
  | "OUTLET"                   // no qualifying active outlet (see getMerchantGoLiveStatus)

export interface MerchantGoLiveStatus {
  hasVerifiedPayoutAccount: boolean
  /** The state of the merchant's current payout account (default one, else the
   *  most recent active one) — lets the setup UI say "verification pending"
   *  / "failed" / "requires review" rather than just "not done". "NONE" =
   *  no active payout account at all. Only VERIFIED satisfies readiness. */
  payoutAccountState      : "NONE" | PayoutVerificationStatus
  hasActiveOutlet         : boolean
  hasProfile               : boolean
  isProfileReviewClear    : boolean
  isPublished              : boolean
  canGoLive                : boolean
  blockers                 : MerchantGoLiveBlocker[]
}

/*
 * Outlet go-live gating — the outlet-level counterpart to MerchantGoLiveStatus.
 * `isClearedToServe` is the outlet's own readiness (clearance, admin status,
 * review, closure) plus what Geography permits at the outlet's own point;
 * `isAcceptingOrders` folds in whether the merchant's storefront is
 * published. Computed live, never stored. See getOutletGoLiveStatus in
 * merchant.outlet.service.ts.
 */
export type OutletClearanceStatus = "PENDING_DOCUMENTS" | "CLEARED"

/*
 * Geography's part of an outlet's readiness (geography slice 9): the Go
 * backend's reason codes for the capability at the outlet's own point, copied
 * as Go answered them (never re-derived), or GEOGRAPHY_UNAVAILABLE when Go
 * could not be asked — which blocks, it never passes (fails closed).
 */
export type OutletGeographyBlocker = GeographyReasonCode | "GEOGRAPHY_UNAVAILABLE"

/*
 * Where an outlet sits and what Geography permits there (Go point policy at
 * the outlet's point; slice 9). Public names only: no zone level, state or
 * configuration, and nothing about restrictions (decision 16). The outlet's
 * own capabilities at its location — not whether any customer can be served
 * (that needs a destination: delivery policy).
 */
export interface OutletGeography {
  /** False when the Go backend could not be asked: every capability reads false. */
  available   : boolean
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

export type OutletGoLiveBlocker =
  | "PENDING_DOCUMENTS"          // a required CRITICAL outlet document isn't approved yet
  | "REVIEW_REJECTED"            // an admin rejected the outlet in content review
  | "OUTLET_SUSPENDED"           // admin-suspended
  | "OUTLET_SUSPENDED_COMPLIANCE"// auto-suspended over an expired CRITICAL document
  | "OUTLET_BANNED"              // decommissioned (terminal; the legacy name is kept)
  | "OUTLET_PENDING_ACTIVATION"  // registered, not yet activated by DailyBread
  | "TEMPORARILY_CLOSED"         // merchant closed it temporarily
  | "MERCHANT_NOT_LIVE"            // the merchant hasn't published their storefront
  | "OUTLET_DEACTIVATED"        // the merchant deactivated this outlet themselves (Outlet.merchantDisabledAt)
  | OutletGeographyBlocker       // Geography does not permit ordering at the outlet's point (Go's reasons)

export interface OutletGoLiveStatus {
  outletId         : string
  clearanceStatus  : OutletClearanceStatus
  isClearedToServe : boolean
  isAcceptingOrders: boolean
  merchantPublished  : boolean
  blockers         : OutletGoLiveBlocker[]
  /** Required, in-force CRITICAL-severity outlet documents and where each one stands. */
  criticalDocuments: Array<{
    documentTypeId: string
    name          : string
    status        : "MISSING" | "PENDING_REVIEW" | "APPROVED" | "EXPIRED" | "REJECTED"
  }>
  geography: OutletGeography
}

/** The merchant and the ERP read the same go-live status: it carries nothing internal. */
export type MerchantOutletGoLiveStatus = OutletGoLiveStatus

//* Admin-facing profile row — the cross-merchant moderation queue at
//* /merchants/profiles needs the owning merchant's name/country alongside the
//* profile itself, same shape convention as MerchantAppeal's admin rows.
export interface MerchantProfileWithMerchant extends MerchantProfile {
  merchant: { id: string; legalBusinessName: string; countryId: string }
}

/*
 * Outlet premises inspection — the meal-plan-eligibility gate (see
 * OutletInspection / getOutletMealPlanReadiness). Deliberately NOT wired to
 * on-demand serving, matching how Uber Eats / DoorDash treat it.
 */
export type OutletInspectionPolicy = "NONE" | "MEAL_PLAN_ONLY" | "ALL"

export type OutletInspectionStatus =
  | "SCHEDULED" | "IN_PROGRESS" | "PASSED" | "FAILED" | "WAIVED" | "CANCELLED"

//* One inspection record. Shared shape; the admin queue extends it with the
//* owning outlet/merchant, and the single-inspection detail response swaps
//* `photoCount` for `photos` (signed view URLs).
export interface OutletInspectionRow {
  id              : string
  outletId        : string
  status          : OutletInspectionStatus
  scheduledFor    : string | null
  inspectorAdminId: string | null
  startedAt       : string | null
  completedAt     : string | null
  validUntil      : string | null
  findings        : string | null
  failureReasons  : string[]
  waiveReason     : string | null
  notes           : string | null
  photoCount      : number
  createdAt       : string
}

export interface AdminOutletInspectionRow extends OutletInspectionRow {
  outlet: { id: string; name: string }
  merchant: { id: string; legalBusinessName: string; countryId: string }
  city  : { name: string } | null
}

export interface OutletInspectionListResult {
  inspections: AdminOutletInspectionRow[]
  counts     : { scheduled: number; inProgress: number; failed: number }
  total      : number
  page       : number
  pageSize   : number
  totalPages : number
}

export interface OutletInspectionDetail extends Omit<OutletInspectionRow, "photoCount"> {
  photos          : string[]   // signed view URLs
  checklist       : unknown
  scheduledByAdminId: string | null
  outlet: { id: string; name: string; merchantId: string }
  merchant: { id: string; legalBusinessName: string; countryId: string }
}

//* Why an outlet can't offer meal plans yet. `getOutletMealPlanReadiness` is
//* the single chokepoint a future meal-plan-creation flow calls — meal-plan
//* ordering itself isn't built yet, so this is the resolver, not an enforced
//* gate anywhere today beyond what it surfaces on the dashboards.
export type OutletMealPlanBlocker =
  | "NOT_CLEARED_TO_SERVE"     // the outlet isn't even cleared for on-demand yet
  | OutletGeographyBlocker     // Geography does not permit meal plans at the outlet's point (Go's reasons)
  | "INSPECTION_REQUIRED"      // no inspection on record and the country requires one
  | "INSPECTION_SCHEDULED"     // a visit is booked but hasn't happened
  | "INSPECTION_IN_PROGRESS"   // a visit is underway, no outcome yet
  | "INSPECTION_FAILED"        // the most recent inspection failed
  | "INSPECTION_EXPIRED"       // passed once, but past its re-inspection date

export interface OutletMealPlanReadiness {
  outletId            : string
  eligible            : boolean
  policy              : OutletInspectionPolicy
  /** Go's mealPlans capability at the outlet's point is effective. */
  geographyAllowsMealPlans: boolean
  inspectionRequired  : boolean
  inspectionStatus    : OutletInspectionStatus | null
  inspectionValidUntil: string | null
  blockers            : OutletMealPlanBlocker[]
}


export interface MerchantDocument {
  id : string
  applicationId : string | null
  merchantId : string | null
  documentTypeId  : string
  documentNumber  : string | null
  storageKey : string
  documentName : string | null
  fileSize : number | null
  mimeType : string | null
  issueDate : string | null
  expiryDate : string | null
  status : DocumentStatus
  uploadedAt : string
  reviewedAt : string | null
  approvedAt : string | null
  rejectedAt : string | null
  rejectionReason : string | null
  revisionNotes : string | null
  supersededBy : string | null
  supersededAt : string | null
  version : number
  createdAt : string
  updatedAt : string
}

// Minimal outlet shape used as a relation on MerchantAccount
// Full Outlet type lives in outlet.ts
export interface OutletSummary {
  id : string
  name : string
  cityId : string
  adminStatus : string
  isMainStore : boolean
  createdAt   : string
}


/*
  * Merchant lifecycle state — derived server-side from MerchantUser +
  * MerchantApplication + MerchantAccount, never stored directly. This is
  * the ONE field the frontend should switch navigation/UI on.
*/
export type MerchantLifecycleState =
  | "NOT_STARTED"     // no MerchantApplication row exists yet
  | "DRAFT"           // application exists, status DRAFT
  | "PENDING_REVIEW"  // status SUBMITTED or UNDER_REVIEW
  | "NEEDS_REVISION"  // status NEEDS_REVISION — editable, resubmit flow
  | "REJECTED"        // status REJECTED — terminal; reopened only by a new application after an overturned appeal
  | "WITHDRAWN"       // status WITHDRAWN — the applicant withdrew it; they may start a new one
  | "ACTIVE"          // MerchantAccount exists and is ACTIVE
  | "SUSPENDED"       // MerchantAccount exists and is SUSPENDED
  | "BANNED"          // MerchantAccount exists and is BANNED

/*
  * GET /api/merchant/v1/auth/session response shape.
  * application/merchantAccount are the SLIM shapes loadMerchantContext
  * actually loads — not the richer MerchantApplicationWithDetails/
  * MerchantAccountWithDetails used by the dedicated GET /application
  * and GET /merchant-account endpoints.
*/

export interface MerchantSessionApplication {
  id              : string
  status          : MerchantApplicationStatus
  countryId       : string
  merchantTypeId    : string
  submittedAt     : string | null
  reviewedAt      : string | null
  approvedAt      : string | null
  rejectionReason : string | null
  revisionNotes   : string | null
  reasonCode      : string | null
}

export interface MerchantSessionAccount {
  id                : string
  status            : MerchantStatus
  countryId         : string
  merchantTypeId      : string
  legalBusinessName : string
  suspensionReason  : string | null
  suspendedAt       : string | null
  suspensionUntil   : string | null
}

/**
 * The signed-in login's membership of its merchant (merchant PLAN 1.2): the
 * fixed role, what the role allows (the Go backend's table) and the outlets it
 * reaches. Additive to the session; null when the login acts for no merchant.
 * The client uses it to show or hide what a member cannot use: it never decides
 * access, the server does.
 */
export interface MerchantSessionMembership {
  merchantId : string
  role       : "MERCHANT_ADMIN" | "OUTLET_MANAGER" | "STAFF"
  permissions: string[]
  outletScope: "ALL" | "RESTRICTED"
  outletIds  : string[]
}

export interface MerchantSessionData {
  state         : MerchantLifecycleState
  merchantUser    : {
    id       : string
    email    : string
    isActive : boolean
    // Present regardless of state — the frontend's BANNED screen
    // needs banReason without a second call, same reasoning as
    // rejectionReason/revisionNotes below.
    isBanned : boolean
    banReason: string | null
    bannedAt : string | null
  }
  application   : MerchantSessionApplication | null
  merchantAccount : MerchantSessionAccount | null
  //* Merchant-level selling readiness — the authoritative getMerchantGoLiveStatus
  //* result, attached by the session controller (one extra awaited call, same
  //* "kept out of the pure session transform" pattern the admin module uses
  //* for hasOpenComplianceIssues). Present only when state is ACTIVE — null
  //* everywhere else (no account, or SUSPENDED/BANNED). Never recomputed
  //* client-side; the frontend renders straight off this.
  goLiveStatus  : MerchantGoLiveStatus | null
  /** Optional: the Go backend serves it; an older answer has none. */
  membership?   : MerchantSessionMembership | null
}


/*
  * Merchant application API contracts
  * These match the existing merchant onboarding routes.
  * Captured here so frontend apps import from @repo/types, not from each other.

  * GET /api/merchant/v1/application
*/
export interface ApplicationResponse {
  id                : string
  status            : MerchantApplicationStatus
  countryId         : string
  merchantTypeId      : string
  otherMerchantType   : string | null
  legalBusinessName : string | null
  registrationNumber: string | null
  taxId             : string | null
  businessEmail     : string | null
  businessPhone     : string | null
  ownerFirstName    : string | null
  ownerLastName     : string | null
  ownerPhone        : string | null
  ownerEmail        : string | null
  businessAddress   : string | null
  addressLine2      : string | null
  postalCode        : string | null
  rejectionReason   : string | null
  revisionNotes     : string | null
  submittedAt       : string | null
  documents         : ApplicationDocumentSummary[]
}

export interface ApplicationDocumentSummary {
  id             : string
  documentTypeId : string
  documentName   : string | null
  status         : DocumentStatus
}

/*
  * POST /api/merchant/v1/application — starts the application. Deliberately
  * tiny: just enough to know which requirements to show next. Matches
  * createApplicationSchema in the backend.
*/
export interface CreateMerchantApplicationRequest {
  countryId        : string
  merchantTypeId     : string
  otherMerchantType? : string
}

/*
  * PATCH /api/merchant/v1/application — every subsequent form page saves
  * its own slice. Every field optional at this layer; format-validated
  * when present. Matches updateApplicationSchema in the backend.
*/

export interface UpdateMerchantApplicationRequest {
  legalBusinessName?  : string
  registrationNumber? : string
  taxId?              : string
  businessEmail?      : string
  businessPhone?      : string
  ownerFirstName?     : string
  ownerLastName?      : string
  ownerPhone?         : string
  ownerEmail?         : string
  businessAddress?    : string
  addressLine2?       : string
  postalCode?         : string
}

/*
  * PATCH /api/merchant/v1/application/scope — separate, destructive
  * action (clears uploaded documents), DRAFT-only. Same shape as
  * create. Matches changeApplicationScopeSchema in the backend.
*/
export type ChangeMerchantApplicationScopeRequest = CreateMerchantApplicationRequest

/*
  * GET /api/merchant/v1/documents — requirements + progress for the
  * caller's own application. No :applicationId param — resolved
  * server-side, a merchant only ever has one application.
*/

export interface DocumentRequirement {
  documentTypeId : string
  name           : string
  isRequired     : boolean
  uploaded       : boolean
  uploadedDocument: UploadedDocumentInfo | null
}

export interface UploadedDocumentInfo {
  id            : string
  documentName  : string | null
  documentTypeId: string
  storageKey    : string
  mimeType      : string | null
  status        : DocumentStatus
}

export interface DocumentRequirementsResponse {
  requirements : DocumentRequirement[]
  progress     : DocumentProgress
}

export interface DocumentProgress {
  requiredTotal    : number
  uploadedRequired : number
  uploadedTotal    : number
  isComplete       : boolean
  percentage       : number
}

/*
  * POST /api/merchant/v1/documents/presign — applicationId removed,
  * resolved server-side from the authenticated merchant's own application.
*/

export interface PresignUploadRequest {
  documentTypeId : string
  fileName       : string
  fileType       : string
}

export interface PresignUploadResponse {
  uploadUrl  : string
  storageKey : string
}

//* POST /api/merchant/v1/documents — applicationId removed, same reason.

export interface UpsertDocumentRequest {
  documentTypeId : string
  storageKey     : string
  documentName   : string
  fileSize       : number
  mimeType       : string
}

export interface UpsertDocumentResponse {
  document : UploadedDocumentInfo
  progress : DocumentProgress
}

/*
 * Roadmap "Merchant document remediation" (CLAUDE.md, 2026-08-26) — the
 * account-level (post-approval) counterpart to DocumentRequirementsResponse
 * above, which is application-scoped only. Reuses PresignUploadRequest/
 * Response as-is for the presign step (identical shape) — only the
 * upsert/status shapes differ, since account-level documents carry
 * version history and richer status than a DRAFT application ever needs.
 */
export type MerchantDocumentActionStatus =
  | "MISSING"        // required, nothing currently uploaded
  | "NOT_UPLOADED"    // optional, nothing currently uploaded
  | "PENDING_REVIEW"
  | "APPROVED"
  | "EXPIRING_SOON"
  | "EXPIRED"
  | "REJECTED"

export interface MerchantAccountDocumentStatusRow {
  documentTypeId  : string
  documentTypeName: string
  isRequired      : boolean
  requiresExpiry  : boolean
  instructions    : string | null
  sampleUrl       : string | null
  actionStatus    : MerchantDocumentActionStatus
  currentDocument : {
    id             : string
    documentTypeId : string
    status         : DocumentStatus
    documentName   : string | null
    mimeType       : string | null
    issueDate      : string | null
    expiryDate     : string | null
    rejectionReason: string | null
    revisionNotes  : string | null
    uploadedAt     : string
    version        : number
  } | null
}

export interface UpsertAccountDocumentRequest {
  documentTypeId : string
  storageKey     : string
  documentName?  : string
  fileSize?      : number
  mimeType?      : string
  documentNumber?: string
  issueDate?     : string
  expiryDate?    : string
}

export interface UpsertAccountDocumentResponse {
  id            : string
  documentTypeId: string
  status        : DocumentStatus
  version       : number
}

/*
 * Outlet documents — the OUTLET-scoped counterpart to the merchant account
 * documents above. Resolved from DocumentTypeConfig rows with scope=OUTLET
 * for the outlet's country + merchant type (+ the outlet's own city, if the
 * type is city-restricted). Carries `severity` because a CRITICAL required
 * outlet document gates the outlet going live at all (see OutletGoLiveStatus
 * / getOutletDocumentRequirements). CITY-scoped documents are a separate,
 * later concern (OutletDocumentInheritance).
 */
export type OutletDocumentSeverity = "LOW" | "MEDIUM" | "CRITICAL"

export interface OutletDocumentStatusRow {
  documentTypeId  : string
  documentTypeName: string
  isRequired      : boolean
  requiresExpiry  : boolean
  severity        : OutletDocumentSeverity
  instructions    : string | null
  sampleUrl       : string | null
  actionStatus    : MerchantDocumentActionStatus
  currentDocument : {
    id             : string
    documentTypeId : string
    status         : DocumentStatus
    documentName   : string | null
    mimeType       : string | null
    issueDate      : string | null
    expiryDate     : string | null
    rejectionReason: string | null
    revisionNotes  : string | null
    uploadedAt     : string
    version        : number
  } | null
}

export interface UpsertOutletDocumentRequest {
  documentTypeId : string
  storageKey     : string
  documentName?  : string
  fileSize?      : number
  mimeType?      : string
  documentNumber?: string
  issueDate?     : string
  expiryDate?    : string
}

export interface UpsertOutletDocumentResponse {
  id            : string
  documentTypeId: string
  status        : DocumentStatus
  version       : number
}

//* Admin-facing outlet document row — the moderation view on the outlet
//* detail page. Same as the merchant's row plus review timestamps.
export interface AdminOutletDocumentRow {
  documentTypeId  : string
  documentTypeName: string
  isRequired      : boolean
  requiresExpiry  : boolean
  severity        : OutletDocumentSeverity
  actionStatus    : MerchantDocumentActionStatus
  currentDocument : {
    id             : string
    documentTypeId : string
    status         : DocumentStatus
    documentName   : string | null
    mimeType       : string | null
    issueDate      : string | null
    expiryDate     : string | null
    rejectionReason: string | null
    revisionNotes  : string | null
    version        : number
    submittedAt    : string
    reviewedAt     : string | null
  } | null
}


export interface CreateOutletRequest {
  name         : string
  addressLine1 : string
  addressLine2?: string
  cityId       : string
  neighborhood?: string
  postalCode?  : string
  latitude     : number
  longitude    : number
  phone?       : string
  email?       : string
  bio?         : string
  /** Kilometres — a genuine measurement, so a float is right here. */
  deliveryRadius?    : number
  /** MINOR UNITS. Named so the unit cannot be mistaken, the same rule
   *  MenuItem.basePriceMinor follows: money is never a float and never a
   *  decimal on the wire. The form converts using the country's own scale. */
  minimumOrderMinor? : number
  deliveryFeeMinor?  : number
}

export interface UpdateOutletRequest {
  name?        : string
  addressLine1?: string
  addressLine2?: string
  neighborhood?: string
  postalCode?  : string
  phone?       : string
  email?       : string
  bio?         : string
  /** Kilometres — a genuine measurement, so a float is right here. */
  deliveryRadius?    : number
  /** MINOR UNITS. Named so the unit cannot be mistaken, the same rule
   *  MenuItem.basePriceMinor follows: money is never a float and never a
   *  decimal on the wire. The form converts using the country's own scale. */
  minimumOrderMinor? : number
  deliveryFeeMinor?  : number
  // Coordinates may change if merchant corrects a pin — re-runs coordinate check
  latitude?    : number
  longitude?   : number
}

export interface OperatingHoursEntry {
  dayOfWeek : "MONDAY" | "TUESDAY" | "WEDNESDAY" | "THURSDAY" | "FRIDAY" | "SATURDAY" | "SUNDAY"
  openTime  : string  // "08:00"
  closeTime : string 
  isClosed  : boolean
}

export interface AddPayoutAccountRequest {
  countryPaymentMethodId: string
  accountHolderName     : string
  // Mobile money
  mobileNetwork?  : string
  mobileNumber?   : string
  // Bank
  bankName?       : string
  branchName?     : string
  bankCode?       : string
  /** Provider bank branch code — only some provider/country/bank combos need
   *  it (e.g. Ghana), not others (e.g. Kenya). Populated by branch selection
   *  in a later phase; the model/contract carry it now so that work needs no
   *  migration. */
  branchCode?     : string
  accountNumber?  : string
  swiftCode?      : string
  iban?           : string
  routingNumber?  : string
  // Digital wallets
  paypalEmail?    : string
  stripeAccountId?: string
  /** Proof of bank-account ownership. REQUIRED where the merchant's country
   *  uses MANUAL bank verification (no provider can resolve an account
   *  there), REJECTED where it uses PROVIDER — the two paths are separate,
   *  there is no fallback between them. Uploaded to R2 before this call
   *  (presign -> PUT -> submit the resulting storageKey), exactly like every
   *  other document in the merchant app. */
  proofDocument?: {
    documentTypeId: string
    storageKey    : string
    documentName? : string
    fileSize?     : number
    mimeType?     : string
  }
}

//* What a merchant must supply to get a BANK payout account verified in their
//* country — drives which variant of the payout form is rendered.
//*   PROVIDER — the provider resolves the account holder's name; no document.
//*   MANUAL   — the merchant asserts the name and proves it with a document
//*              (a stamped bank confirmation letter or recent statement),
//*              which an admin reviews by hand.
export interface PayoutProofDocumentType {
  id          : string
  name        : string
  description : string | null
  instructions: string | null
  sampleUrl   : string | null
}

export interface PayoutVerificationRequirement {
  mode: "PROVIDER" | "MANUAL"
  /** The document type to upload. Always null in PROVIDER mode; in MANUAL
   *  mode null means the country hasn't configured one yet — the account is
   *  still accepted and simply goes to manual review without a document. */
  proofDocumentType: PayoutProofDocumentType | null
}

//* Available OUTBOUND CountryPaymentMethod rows a merchant can choose from —
//* GET /merchant/v1/payouts/methods. Slimmer than the ERP's own
//* CountryPaymentMethodConfig (types/payment-method.types.ts) — no
//* ourAccountDetails/verificationConfig, which are platform-internal.
export interface AvailablePayoutMethod {
  id           : string
  countryId    : string
  direction    : "OUTBOUND"
  status       : "ACTIVE" | "INACTIVE" | "DEPRECATED"
  displayOrder : number
  paymentMethod: { name: string; type: "MOBILE_MONEY" | "BANK" | "DIGITAL_WALLET" | "CARD"; logoUrl: string | null; code: string; description: string | null }
}

export type PayoutVerificationStatus = "PENDING" | "VERIFIED" | "FAILED" | "REQUIRES_REVIEW"

/** Safe, stable internal code for *why* a payout account isn't VERIFIED —
 *  shown (as a friendly label) on the ERP review surface. Mirrors the
 *  backend PayoutVerificationFailureCode. Never a raw provider string. */
export type PayoutVerificationFailureCode =
  | "PROVIDER_UNSUPPORTED"
  | "PROVIDER_UNAVAILABLE"
  | "PROVIDER_REJECTED"
  | "INVALID_ACCOUNT"
  | "NAME_MISMATCH"
  | "DUPLICATE_ACCOUNT"
  | "ADD_VELOCITY"
  | "MANUAL_REJECTION"

// CLAUDE.md #7 — the sensitive banking identifiers are AES-256-GCM encrypted
// at rest and are never returned in the clear. Clients get masked forms only.
export interface PayoutMaskedDetails {
  bankCode?     : string
  branchCode?   : string
  accountNumber?: string
  swiftCode?    : string
  iban?         : string
  routingNumber?: string
  mobileNumber? : string
}

// Advisory risk signals set at creation / review.
export type PayoutRiskFlag = "NAME_MISMATCH" | "ADD_VELOCITY" | "DUPLICATE_IDENTIFIER"

export interface MerchantPayoutAccount {
  id                    : string
  merchantId              : string
  countryPaymentMethodId: string
  isDefault             : boolean
  isActive              : boolean
  accountHolderName     : string | null
  bankName              : string | null
  branchName            : string | null
  mobileNetwork         : string | null
  paypalEmail           : string | null
  stripeAccountId       : string | null
  // masked "••••1234" forms of the encrypted identifiers — display only
  masked                : PayoutMaskedDetails | null
  // admin-only review signals — omitted from merchant-facing responses
  riskFlags?            : PayoutRiskFlag[]
  nameMatchScore?       : number | null
  verificationStatus    : PayoutVerificationStatus
  verificationMethod    : string | null
  /** Safe code for why it's not VERIFIED — see PayoutVerificationFailureCode. */
  verificationFailureCode: PayoutVerificationFailureCode | null
  failureReason         : string | null
  verifiedAt            : string | null
  createdAt             : string
  updatedAt             : string
  countryPaymentMethod  : { paymentMethod: { name: string; type: string; logoUrl: string | null; code: string } }
}

//* Merchant 1E — GET /merchant/v1/payouts/banks. `code` is what must be
//* submitted back as AddPayoutAccountRequest.bankCode — the same provider
//* bank identifier the bank-resolution verification capability expects,
//* never re-derived from `name`. A distinct type from Finance's own
//* NormalizedBank (identical shape today) — the merchant API contract stays
//* decoupled from Finance's internal provider-adapter surface.
export interface MerchantPayoutBankOption {
  code: string
  name: string
}

export interface MerchantSupportedBanks {
  //* false = the merchant's country has no configured bank-list capability
  //* yet (not an error — a normal, expected state). `banks` is always []
  //* when false.
  supported: boolean
  banks    : MerchantPayoutBankOption[]
}

export type idParam = { id: string }