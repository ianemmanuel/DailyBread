//* src/backend/merchant.ts
//! NEVER import this file in frontend apps — it depends on Express types.

import type { Request } from "express"
import type { 
  MerchantSessionApplication, 
  MerchantSessionAccount, 
  MerchantLifecycleState 
} from "../domain/merchant"

export type {
  MerchantType,
  MerchantTypeCountry,
  CreateMerchantTypeRequest,
  UpdateMerchantTypeRequest,
  AssignMerchantTypeToCountryRequest,
  DocumentTypeConfig,
  DocumentTypeMerchantType,
  CreateDocumentTypeRequest,
  UpdateDocumentTypeRequest,
  AssignDocumentTypeToMerchantTypeRequest,
  MerchantUser,
  MerchantApplication,
  MerchantApplicationWithDetails,
  MerchantAccount,
  MerchantAccountWithDetails,
  MerchantProfile,
  ProfileReviewStatus,
  UpsertMerchantProfileRequest,
  MerchantFoodTag,
  MerchantFoodTagOptions,
  ProfileMediaKind,
  ProfileMediaPresignRequest,
  ProfileMediaPresignResponse,
  MerchantGoLiveStatus,
  MerchantGoLiveBlocker,
  OutletGoLiveStatus,
  MerchantOutletGoLiveStatus,
  OutletGeography,
  OutletGeographyBlocker,
  OutletClearanceStatus,
  OutletGoLiveBlocker,
  OutletInspectionPolicy,
  OutletInspectionStatus,
  OutletInspectionRow,
  AdminOutletInspectionRow,
  OutletInspectionListResult,
  OutletInspectionDetail,
  OutletMealPlanBlocker,
  OutletMealPlanReadiness,
  MerchantProfileWithMerchant,
  MerchantDocument,
  OutletSummary,
  MerchantLifecycleState,
  MerchantSessionApplication,
  MerchantSessionAccount,
  MerchantSessionData,
  MerchantSessionMembership,
  ApplicationResponse,
  ApplicationDocumentSummary,
  CreateMerchantApplicationRequest,
  UpdateMerchantApplicationRequest,
  ChangeMerchantApplicationScopeRequest,
  DocumentRequirement,
  UploadedDocumentInfo,
  DocumentRequirementsResponse,
  DocumentProgress,
  PresignUploadRequest,
  PresignUploadResponse,
  UpsertDocumentRequest,
  UpsertDocumentResponse,
  MerchantDocumentActionStatus,
  MerchantAccountDocumentStatusRow,
  UpsertAccountDocumentRequest,
  UpsertAccountDocumentResponse,
  OutletDocumentSeverity,
  OutletDocumentStatusRow,
  UpsertOutletDocumentRequest,
  UpsertOutletDocumentResponse,
  AdminOutletDocumentRow,
  CreateOutletRequest,
  UpdateOutletRequest,
  OperatingHoursEntry,
  AddPayoutAccountRequest,
  PayoutVerificationRequirement,
  PayoutProofDocumentType,
  AvailablePayoutMethod,
  MerchantPayoutAccount,
  MerchantPayoutBankOption,
  MerchantSupportedBanks,
  PayoutVerificationStatus,
  PayoutMaskedDetails,
  PayoutRiskFlag,
  idParam,
} from "../domain/merchant"

//* The merchant's geography is the Go backend's since geography slice 9
//* (MerchantGeographyCity, MerchantCoverage, MerchantPlacement).


//* STEP 1 output — set by verifyMerchantToken, before MerchantUser is loaded.
export interface AuthenticatedMerchantRequest extends Request {
  merchantClerkUserId: string
}

/*
  * Request-context shape populated by loadMerchantContext. Same field
  * shapes as MerchantSessionData's application/merchantAccount (the slim,
  * loadMerchantContext-loaded versions) — not the richer *WithDetails
  * types, which only the dedicated GET /application and GET
  * /merchant-account endpoints fetch.
*/
export interface MerchantContext {
  user: {
    id       : string
    email    : string
    isActive : boolean
    isBanned : boolean
    banReason: string | null
    bannedAt : string | null
  }
  application: MerchantSessionApplication | null
  account    : MerchantSessionAccount | null
  /** The membership the login acts through; null when it acts for no merchant. */
  member     : MerchantMemberContext | null
  state      : MerchantLifecycleState
}

/*
 * The login's membership of `account` (merchant PLAN 1.3): its fixed role,
 * what the role allows (the Go backend's table) and the outlets it reaches.
 * `id` is null only for an applicant Go has not reconciled yet.
 */
export interface MerchantMemberContext {
  id         : string | null
  role       : "MERCHANT_ADMIN" | "OUTLET_MANAGER" | "STAFF"
  permissions: string[]
  outletScope: "ALL" | "RESTRICTED"
  /** The outlets a RESTRICTED member reaches; empty for ALL. */
  outletIds  : string[]
}

//* After the full chain runs — what controllers receive.
export interface MerchantRequest extends AuthenticatedMerchantRequest {
  merchant: MerchantContext
}