//* src/frontend/admin.ts


//* ─── Admin dashboard type exports ────────────────────────────────────────────
// This is the ONLY file Next.js dashboard components should import from.
//? Usage: import type { AdminSessionData } from "@repo/types/admin-app"
//! Never import from @repo/types/backend — that file depends on Express.

//* API

export type { 
    SessionRole, 
    AdminSessionData, 
    SessionScope, 
    SessionScopeContext,
    AdminScopeTier,
} from "../domain/admin"

export type { 
    CountryKPIs, 
    KPITrend, 
    CityKPIs, 
    OutletKPIs, 
    MerchantKPIs, 
    KPIResult
} from "../domain/kpi"

//* Merchant applications — review workflow (Merchant Applications vertical slice)
export type {
    AdminActionReason,
    RejectApplicationRequest,
    MarkApplicationNeedsRevisionRequest,
    ApproveApplicationResponse,
} from "../domain/admin"

//* ENUMS
export type { AdminPermissionKey } from "../enums/admin"
export { AdminPermissions } from "../enums/admin"
export type { AdminRoleName } from "../enums/admin"
export { AdminRoleNames } from "../enums/admin"
export { AdminUserStatus } from "../enums/admin"
export { AdminScopeType } from "../enums/admin"
export {
  HERO_PRIORITY_TIERS,
  HeroPromotionPriority,
  priorityForTier,
  tierForPriority,
  tierRequiresEndDate,
} from "../enums/marketing"
export type { HeroPromotionPriorityTier } from "../enums/marketing"
export { MerchantApplicationStatus } from "../enums/merchant"
export { DocumentStatus } from "../enums/document"

export type { GeoStatus } from "../enums/geography"

//* DOMAIN TYPES

//* Geography
export type {
    Country,
    CountrySummaryResult,
    CountryListResult,
    CountryWithCities,
    CountryCity,
    CountryMerchantSnapshot,
    CountryOnboardingLeaderboardEntry,
    UpdateCountryRequest,
} from "../domain/country"

//* Merchant types
export type {
    MerchantTypeSummary,
    MerchantTypeListResult,
    MerchantTypeStats,
} from "../domain/merchant"
export type { MerchantTypeStatus } from "../enums/merchant"
export type {
    City,
    CityDetail,
    CityList,
    CityActions,
    CityCountryRef,
    CreateCityRequest,
    UpdateCityRequest,
    ActivateCityRequest,
    DeactivateCityRequest,
    CityOutletSnapshot,
    CityOutletLeaderboardEntry,
} from "../domain/city"

export type { BoundingBox } from "../domain/geography"
export type { GeoPoint } from "../domain/geography"

export type { ApiSuccess, ApiErrorResponse } from "../shared/common"

//* Finance domain (Phase 1A + 1B).
export type {
  Money,
  Currency,
  CreateCurrencyRequest,
  UpdateCurrencyRequest,
  PaymentProvider,
  PaymentProviderListResult,
  CreatePaymentProviderRequest,
  UpdatePaymentProviderRequest,
  SetFinanceReferenceStatusRequest,
  CountryProviderAccount,
  CreateCountryProviderAccountRequest,
  UpdateCountryProviderAccountRequest,
  SuspendRequest,
  CountryFinancialConfig,
  SetBankVerificationProviderAccountRequest,
  SetBankVerificationModeRequest,
  SetOperationalSwitchesRequest,
  ReadinessCheck,
  FinancialReadiness,
  CountryFinancialConfigView,
  ProviderGatewayStatus,
  CountryPaymentMethodWithProvider,
  SetPaymentMethodProviderAccountRequest,
  ProviderWebhookEvent,
  ProviderBankListTestResult,
  ProviderCurrencyInfo,
  AdminPayoutAccountStatusFilter,
  AdminPayoutAccountListItem,
  AdminPayoutAccountListResult,
  AdminPayoutAccountAuditEntry,
  AdminPayoutAccountDetail,
  AdminPayoutProofDocument,
} from "../domain/finance"
export type { PayoutVerificationFailureCode, PayoutRiskFlag } from "../domain/merchant"
export {
  FinanceReferenceStatus,
  PaymentProviderCapability,
  PAYMENT_PROVIDER_CAPABILITIES,
  INTEGRATION_PROVIDER_CAPABILITIES,
  BUSINESS_PROVIDER_CAPABILITIES,
  PaymentEnvironment,
  CountryFinancialConfigStatus,
  BankVerificationMode,
  CountryProviderAccountStatus,
  ProviderWebhookEventStatus,
  FINANCIAL_READINESS_REASON_LABELS,
} from "../enums/finance"
export type { FinancialReadinessReason, NormalizedWebhookEventType } from "../enums/finance"
/* ── Marketing: storefront hero promotions ─────────────────────────────────
 *
 * What the ERP sends and receives. The IMAGE fields are read-only here on
 * purpose: the server derives them from the original it processed, so a write
 * payload has no way to name an object or claim a size.
 */

import type { HeroPromotionPriorityTier } from "../enums/marketing"

/** MARKET = one market (a Geography MarketplaceArea); it replaced CITY. */
export type HeroPromotionScope = "MARKET" | "COUNTRY" | "GLOBAL"
export type HeroPromotionStatus = "DRAFT" | "PUBLISHED" | "ARCHIVED"

export interface HeroPromotionImage {
  url: string
  width: number | null
  height: number | null
  blurDataUrl: string | null
  alt: string | null
}

export interface HeroPromotion {
  id: string
  scope: HeroPromotionScope
  marketplaceAreaId: string | null
  countryId: string | null
  eyebrow: string | null
  headline: string
  subheadline: string | null
  ctaLabel: string | null
  ctaHref: string | null
  image: HeroPromotionImage | null
  imageWidth: number | null
  imageHeight: number | null
  imageBlurDataUrl: string | null
  imageAlt: string | null
  status: HeroPromotionStatus
  /** The stored ranking number. `priorityTier` is what an admin chooses. */
  priority: number
  /** Derived from `priority` by the server, so the ERP never re-bands it. */
  priorityTier: HeroPromotionPriorityTier
  /**
   * Whether THIS admin may write this promotion.
   *
   * Computed by the server from the same guard that would refuse the write, so
   * the ERP shows a read-only view instead of a form that 403s — and cannot
   * drift from the rule by re-deriving scope in the browser (principle 1).
   * Reading is deliberately wider than writing: every promotion is visible to
   * anyone with `marketing:promotions:read`.
   */
  canManage: boolean
  startsAt: string | null
  endsAt: string | null
  publishedAt: string | null
  createdAt: string
  updatedAt: string
  /**
   * A MARKET promotion's market, named by Geography when the promotion is
   * read. `name` and `slug` are null when that market is no longer listed.
   */
  market: { id: string; name: string | null; slug: string | null } | null
  country: { id: string; name: string; slug: string } | null
}

export interface HeroPromotionList {
  items: HeroPromotion[]
  page: number
  pageSize: number
  /** Rows matching the CURRENT filters. */
  total: number
  /** Across every promotion, ignoring the filters — so a forgotten draft is
   *  visible from whichever view the admin happens to be looking at. */
  statusCounts: { DRAFT: number; PUBLISHED: number; ARCHIVED: number }
  /**
   * What a visitor with no location sees right now, resolved through the same
   * function the storefront calls. `null` means nothing is scheduled globally
   * and the storefront is showing its own built-in hero.
   */
  globalFallback: { headline: string; hasImage: boolean } | null
}

export interface HeroPromotionPresignResponse {
  uploadUrl: string
  storageKey: string
}

//* Marketplace areas (geography slice 5; served by the Go backend)
export type {
    MarketplaceArea,
    MarketplaceAreaState,
    MarketplaceAreaBoundary,
    MarketplaceAreaActions,
    MarketplaceAreaList,
    MarketplaceAreaRevision,
    MarketplaceAreaRevisionAction,
    CreateMarketplaceAreaRequest,
    UpdateMarketplaceAreaRequest,
    SetMarketplaceAreaBoundaryRequest,
    SetMarketplaceAreaPolicyRequest,
    MarketplaceAreaTransitionRequest,
    MarketplaceAreaOsmPreview,
    MarketplaceAreaErrorCode,
} from "../domain/marketplace-area"

//* Operational zones (geography slice 6; served by the Go backend)
export type {
    OperationalZone,
    OperationalZoneState,
    OperationalZoneActions,
    OperationalZoneCapabilities,
    OperationalZoneList,
    OperationalZoneRevision,
    OperationalZoneRevisionAction,
    CreateOperationalZoneRequest,
    UpdateOperationalZoneRequest,
    SetOperationalZoneBoundaryRequest,
    SetOperationalZoneCapabilitiesRequest,
    OperationalZoneTransitionRequest,
    OperationalZoneErrorCode,
} from "../domain/operational-zone"

//* Geographic restrictions (geography slice 7; served by the Go backend)
export type {
    GeographicRestriction,
    GeographicRestrictionState,
    GeographicRestrictionTargetKind,
    GeographicRestrictionCategory,
    GeographicRestrictionEffects,
    GeographicRestrictionActions,
    GeographicRestrictionList,
    GeographicRestrictionRevision,
    GeographicRestrictionRevisionAction,
    CreateGeographicRestrictionRequest,
    ModifyGeographicRestrictionRequest,
    LiftGeographicRestrictionRequest,
    GeographicRestrictionErrorCode,
} from "../domain/geographic-restriction"
export { GEOGRAPHIC_RESTRICTION_CATEGORIES } from "../domain/geographic-restriction"

//* Geography evaluation: the admin location check (geography slice 8)
export type {
    GeographyReasonCode,
    GeographyDecision,
    GeographyCapability,
    GeographyCheckCountry,
    GeographyCheckArea,
    GeographyCheckZone,
    GeographyCheckRestriction,
    GeographyCheckOutcome,
    GeographyCheckResult,
    OutletOutside,
    OutletsOutsideResult,
} from "../domain/geography-evaluation"
export { GEOGRAPHY_REASON_CODES, GEOGRAPHY_CAPABILITIES } from "../domain/geography-evaluation"

//* Documents and compliance (merchant Part 3; served by the Go backend)
export type {
    ComplianceDocumentScope,
    DocumentTypeScope,
    ComplianceSeverity,
    VerificationMethod,
    EnforcementAction,
    AcknowledgedImpact,
    EndRequirementRequest,
    RequirementImpact,
    RequirementRule,
    RequirementSetReason,
    DocumentTypeConfig,
    DocumentTypeListResult,
    RequirementTerms,
    AddRequirementRequest,
    EditRequirementRequest,
    ResolvedRequirement,
    ApplicationRequirementSet,
    RequirementChange,
    ApplicationRequirementSets,
    MerchantDocumentActionStatus,
    AdminComplianceDocument,
    AdminDocumentRow,
    AdminComplianceState,
    DocumentDecision,
    DocumentHistory,
    DocumentQueueItem,
    DocumentQueueResult,
    DocumentDecisionRequest,
    ComplianceIssueKind,
    ComplianceIssueStatus,
    ComplianceCaseStatus,
    ComplianceCaseInfo,
    ComplianceIssueItem,
    ComplianceOverviewResult,
    ComplianceMerchantGroup,
    ComplianceGroupsResult,
    MerchantComplianceDetail,
    ClaimAllComplianceResult,
    OutletInspectionPolicy,
    OutletInspectionStatus,
    AdminOutletInspectionRow,
    OutletInspectionListResult,
    InspectionPhoto,
    OutletInspectionDetail,
} from "../domain/compliance"
export { DOCUMENT_REASONS } from "../domain/compliance"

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
  AdminOutletRecord,
  AdminOutletDetail,
  AdminOutletList,
  OutletProfile,
  ReadinessLevel,
  OutletReadinessLevels,
  OutletReadinessPolicy,
  OutletReadinessPolicyList,
} from "../domain/outlet"
