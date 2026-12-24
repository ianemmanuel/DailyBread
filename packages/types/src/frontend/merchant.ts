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
//*   - reviewer ownership — an admin-side accountability mechanism the
//*     merchant-facing endpoints never return

export { MerchantApplicationStatus } from "../enums/merchant"

export type {
  MerchantLifecycleState,
  MerchantSessionData,
  MerchantSessionMembership,
  MerchantSessionApplication,
  MerchantSessionAccount,
  MerchantDocument,
  DocumentProgress,
  PresignUploadRequest,
  PresignUploadResponse,
  MerchantProfile,
  ProfileReviewStatus,
  UpsertMerchantProfileRequest,
  MerchantFoodTag,
  MerchantFoodTagOptions,
  ProfileMediaKind,
  ProfileMediaPresignRequest,
  ProfileMediaPresignResponse,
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

//* Geometry shapes the outlet location picker consumes (domain/geography.ts).
export type {
  GeoPoint,
  GeoJsonPolygon,
  GeoJsonMultiPolygon,
} from "../domain/geography"

//* The merchant's geography (geography slice 9; served by the Go backend).
export type {
  GeographyReasonCode,
  MerchantGeographyCity,
  MerchantCoverage,
  MerchantCoverageArea,
  MerchantPlacement,
} from "../domain/geography-evaluation"

//* Documents and inspections (merchant Part 3; served by the Go backend)
export type {
  ComplianceDocument,
  ComplianceSeverity,
  MerchantDocumentActionStatus,
  MerchantAccountDocumentStatusRow,
  OutletDocumentStatusRow,
  PresignDocumentRequest,
  PresignDocumentResponse,
  UpsertDocumentRequest,
  UpsertAccountDocumentRequest,
  UpsertOutletDocumentRequest,
  OutletInspectionPolicy,
  OutletInspectionStatus,
  MerchantInspection,
  MerchantInspections,
} from "../domain/compliance"

import type { MerchantApplication, DocumentProgress } from "../domain/merchant"
import type { ComplianceDocument } from "../domain/compliance"
import type { MerchantApplicationStatus } from "../enums/merchant"

/*
 * Applications, as the Go backend serves them to their applicant (merchant
 * PLAN 2.3-2.5). Never a reviewer, an internal note or a risk signal.
 */

/** One thing a reviewer asked to be changed. */
export interface ApplicationRevisionItem {
  target          : "FIELD" | "DOCUMENT" | "GENERAL"
  field           : string | null
  documentTypeId  : string | null
  documentTypeName: string | null
  message         : string
}

export interface ApplicationTimelineEntry {
  event  : "SUBMITTED" | "RESUBMITTED" | "REVISION_REQUESTED" | "APPROVED" | "REJECTED"
  at     : string
  message: string | null
  items  : ApplicationRevisionItem[]
}

/** GET /merchant/v1/application. */
export interface MerchantApplicationDetail extends MerchantApplication {
  withdrawnAt          : string | null
  previousApplicationId: string | null
  /** The overturned appeal this application was opened from; its details are carried over. */
  appealId             : string | null
  country     : { id: string; name: string; code: string; slug: string; currency: string; currencySymbol?: string | null; phoneCode: string }
  merchantType: { id: string; name: string; slug: string }
  timeline    : ApplicationTimelineEntry[]
  canWithdraw : boolean
  /** The application is finished without a merchant: a new one may be started. */
  canStartNew : boolean
}

/** The applicant's own upload. */
export type ApplicationDocument = Pick<ComplianceDocument,
  | "id" | "documentTypeId" | "documentNumber" | "documentName" | "fileSize" | "mimeType" | "status" | "issueDate"
  | "expiryDate" | "reviewedAt" | "rejectionReason" | "revisionNotes" | "version">

/** A document an application is asked for, and where the applicant's own stands. */
export interface ApplicationRequirement {
  documentTypeId  : string
  name            : string
  description     : string | null
  instructions    : string | null
  sampleUrl?      : string | null
  requiresExpiry  : boolean
  isRequired      : boolean
  /** The law asks for it: an application cannot be approved without it. */
  legallyMandatory: boolean
  uploaded        : boolean
  uploadedDocument: ApplicationDocument | null
}

/** GET /merchant/v1/documents/requirements. */
export interface DocumentRequirementsResponse {
  application : { id: string; status: MerchantApplicationStatus }
  requirements: ApplicationRequirement[]
  progress    : DocumentProgress
}

interface ApplicationReadiness {
  requirements   : ApplicationRequirement[]
  progress       : DocumentProgress
  missingRequired: { documentTypeId: string; name: string }[]
  missingFields  : { field: string; message: string }[]
  canSubmit      : boolean
}

/** GET /merchant/v1/application/preview. */
export interface MerchantApplicationPreview extends ApplicationReadiness {
  application: Omit<MerchantApplicationDetail, "timeline" | "canWithdraw" | "canStartNew">
}

/** GET /merchant/v1/operating-formats: those the merchant's country offers. */
export interface OperatingFormatOption {
  id         : string
  code       : string
  name       : string
  description: string | null
}

export type OutletApplicationKind = "NEW_OUTLET" | "REASSESSMENT"

/** A row of GET /merchant/v1/outlet-applications. */
export interface OutletApplicationSummary {
  id                 : string
  kind               : OutletApplicationKind
  outletId           : string | null
  name               : string | null
  status             : `${MerchantApplicationStatus}`
  cityName           : string | null
  operatingFormatName: string | null
  submittedAt        : string | null
  createdAt          : string
  updatedAt          : string
}

/** The fields an applicant writes. In a request an absent one is untouched, an empty one cleared. */
export interface OutletApplicationFields {
  operatingFormatId: string | null
  cityId           : string | null
  name             : string | null
  addressLine1     : string | null
  addressLine2     : string | null
  neighborhood     : string | null
  postalCode       : string | null
  latitude         : number | null
  longitude        : number | null
  phone            : string | null
  email            : string | null
  bio              : string | null
  deliveryRadius   : number | null
  deliveryFeeMinor : number | null
  minimumOrderMinor: number | null
}

/** GET /merchant/v1/outlet-applications/{id}. */
export interface OutletApplicationDetail extends OutletApplicationFields, ApplicationReadiness {
  id             : string
  kind           : OutletApplicationKind
  /** The outlet this application reopens, or the one its approval created. */
  outletId       : string | null
  status         : `${MerchantApplicationStatus}`
  submittedAt    : string | null
  createdAt      : string
  city           : { id: string; name: string } | null
  operatingFormat: { id: string; name: string; code: string } | null
  timeline       : ApplicationTimelineEntry[]
  canEdit        : boolean
  canWithdraw    : boolean
}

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

//* Outlets: trading, readiness, hours and availability (merchant Part 4;
//* served by the Go backend)
export type {
  OutletRecord,
  OutletRecordDetail,
  OutletLifecycleStatus,
  OutletClearanceStatus,
  OutletTrading,
  OutletTradingReason,
  OutletClosedReason,
  OutletAvailabilityMode,
  OutletPlace,
  OperatingDay,
  OutletOperatingHours,
  OutletReadiness,
  OutletReadinessCode,
  OutletReadinessSeverity,
  OutletMealPlans,
  OutletMealPlanBlocker,
  MerchantSetupStatus,
  MerchantSetupItem,
  MerchantOutletDetail,
  MerchantOutletList,
  OutletAvailability,
  SetOutletAvailabilityRequest,
  MerchantOperatingHours,
  OutletProfile,
  OutletProfileChoice,
  SaveOutletProfileRequest,
} from "../domain/outlet"
