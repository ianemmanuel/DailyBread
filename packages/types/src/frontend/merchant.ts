//* Frontend-safe merchant types — the entry point apps/merchant-dashboard
//* should import from (`@repo/types/merchant-app`).
//*
//* Application/session/document shapes below are thin re-exports of
//* packages/types/src/domain/merchant.ts, the actual source of truth —
//* never hand-duplicated here, so they can't drift out of sync with the
//* backend again. Only Country/MerchantType are hand-declared, because
//* they represent a genuinely different (slimmer) shape than
//* domain/country.ts's Country entity: the exact response of
//* GET /meta/v1/onboarding/{countries,merchant-types}, not the full
//* admin-facing Country/MerchantType row.
//*
//* Deliberately excludes:
//*   - anything Express-dependent (only in ../backend/merchant.ts, which
//*     frontend apps must never import — it depends on the express
//*     Request type)
//*   - assignedReviewerId / reviewedById — internal reviewer-ownership
//*     ids the merchant-facing backend endpoints never return (reviewer
//*     ownership is an admin-side accountability mechanism only)

export { MerchantApplicationStatus } from "../enums/merchant"

export type {
  MerchantLifecycleState,
  MerchantSessionData,
  MerchantSessionApplication,
  MerchantSessionAccount,
  MerchantDocument,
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
  OutletInspectionStatus,
  OutletInspectionRow,
  OutletInspectionPolicy,
  OutletMealPlanBlocker,
  OutletMealPlanReadiness,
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
  CreateMerchantApplicationRequest,
  UpdateMerchantApplicationRequest,
  ChangeMerchantApplicationScopeRequest,
} from "../domain/merchant"

//* Operational-geography shapes the outlet location picker consumes.
//* Sourced from domain/geography.ts, the shared source of truth — the
//* merchant-facing subset only (no ZoneLevel, no admin metadata).
export type {
  GeoPoint,
  GeoJsonPolygon,
  GeoJsonMultiPolygon,
  ZoneBoundary,
} from "../domain/geography"

//* The merchant's geography (geography slice 9; served by the Go backend).
export type {
  GeographyReasonCode,
  MerchantGeographyCity,
  MerchantCoverage,
  MerchantCoverageArea,
  MerchantPlacement,
} from "../domain/geography-evaluation"


import type { MerchantApplicationWithDetails } from "../domain/merchant"

/*
 * GET /merchant/v1/application/get and GET /merchant/v1/application/preview
 * response shape. Matches MerchantApplicationWithDetails exactly minus
 * assignedReviewerId/reviewedById, which the backend strips before
 * returning an application to the merchant that owns it — see
 * merchant.application.service.ts's getApplication/previewApplication.
 *
 * Not the same as MerchantSessionApplication, which is the slim shape
 * loaded on every request by loadMerchantContext and returned by
 * GET /merchant/v1/auth/session.
 */
export type MerchantApplicationDetail = Omit<MerchantApplicationWithDetails, "assignedReviewerId" | "reviewedById">

//* Represents a country for onboarding dropdowns — the exact shape of
//* GET /meta/v1/onboarding/countries. Not domain/country.ts's Country,
//* which carries cities/audit fields that endpoint never selects.
export interface Country {
  id: string
  name: string
  code: string
  currency: string
  phoneCode: string
  currencySymbol?: string | null
}

//* Represents a merchant type for onboarding dropdowns — the exact shape
//* of GET /meta/v1/onboarding/merchant-types.
export interface MerchantType {
  id: string
  name: string
  description?: string | null
}
