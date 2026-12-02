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
  MerchantOutletZone,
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

//* Merchant-facing operational geography — the outlet location picker's shapes.
export type {
  OutletPlacement,
  OutletPlacementStatus,
  OutletPlacementCapabilities,
  CityCoverage,
  CityCoverageZone,
} from "../domain/geography"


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
  state      : MerchantLifecycleState
}

//* After the full chain runs — what controllers receive.
export interface MerchantRequest extends AuthenticatedMerchantRequest {
  merchant: MerchantContext
}