import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
  handleListDiscounts,
  handleGetDiscount,
  handleGetDiscountDetail,
  handleSuspendDiscount,
  handleLiftSuspension,
} from "../../controllers/admin.discount.controller"
import {
  handleListApplications,
  handleExportApplicationsCsv,
  handleGetApplication,
  handleApproveApplication,
  handleRejectApplication,
  handleMarkApplicationNeedsRevision,
  handleMarkUnderReview,
  handleClaimApplication,
  handleReassignApplication,
  handleEscalateApplication,
  handleListEligibleReviewTargets,
  handleListMerchantAccounts,
  handleExportMerchantAccountsCsv,
  handleGetMerchantAccount,
  handleSuspendMerchant,
  handleReinstateMerchant,
  handleBanMerchant,
  handleUnbanMerchant,
  handleApproveDocument,
  handleRejectDocument,
} from "../../controllers/admin.merchant.controller"
import { handleGetDocumentSignedUrl } from "../../controllers/admin.document.controller"
import { handleVerifyPayoutAccount, handleRejectPayoutAccount, handlePlacePayoutHold, handleReleasePayoutHold } from "../../controllers/admin.merchant.payout.controller"
import { handleUpdateMerchantCommissionRate, handleGetMerchantCommissionRateHistory } from "../../controllers/admin.merchant.commission.controller"
import {
  handleGetExpiringDocuments,
  handleGetExpiredDocuments,
  handleGetComplianceOverview,
  handleGetMerchantComplianceGroups,
  handleGetMerchantComplianceDetail,
  handleClaimAllComplianceIssuesForMerchant,
  handleNotifyMerchantAboutMissingPayoutAccount,
  handleExportComplianceIssuesCsv,
  handleCreateComplianceWaiver,
  handleRevokeComplianceWaiver,
  handleClaimComplianceCase,
  handleEscalateComplianceCase,
  handleReassignComplianceCase,
  handleListEligibleComplianceTargets,
  handleNotifyMerchantAboutComplianceIssue,
} from "../../controllers/admin.merchant.compliance.controller"
import {
  handleLogAppeal,
  handleListAppeals,
  handleExportAppealsCsv,
  handleGetAppeal,
  handleClaimAppeal,
  handleEscalateAppeal,
  handleReassignAppeal,
  handleListEligibleAppealTargets,
  handleResolveAppeal,
} from "../../controllers/admin.merchant.appeal.controller"
import {
  handleListMerchantProfiles,
  handleExportMerchantProfilesCsv,
  handleGetMerchantProfileForAdmin,
  handleApproveMerchantProfile,
  handleRejectMerchantProfile,
} from "../../controllers/admin.merchantProfile.controller"
import {
  handleListOutlets,
  handleExportOutletsCsv,
  handleGetOutletForAdmin,
  handleApproveOutlet,
  handleRejectOutlet,
  handleSuspendOutlet,
  handleReinstateOutlet,
  handleBanOutlet,
  handleUnbanOutlet,
} from "../../controllers/admin.outlet.controller"
import {
  handleGetOutletDocuments,
  handleGetOutletDocumentSignedUrl,
  handleApproveOutletDocument,
  handleRejectOutletDocument,
} from "../../controllers/admin.outletDocument.controller"
import {
  handleListInspections,
  handleGetOutletInspections,
  handleGetInspection,
  handleScheduleInspection,
  handleWaiveInspection,
  handleStartInspection,
  handleRecordInspection,
  handleCancelInspection,
  handlePresignInspectionPhoto,
  handleAttachInspectionPhotos,
} from "../../controllers/admin.outletInspection.controller"


 
const merchantRouter: Router = Router()

// Applications
merchantRouter.get("/applications", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_READ ), handleListApplications)
// Must be registered before "/applications/:id" — otherwise Express would
// match "export" as an :id value first.
merchantRouter.get("/applications/export", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_READ), handleExportApplicationsCsv)
merchantRouter.get("/applications/:id", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_READ ), handleGetApplication)
merchantRouter.post("/applications/:id/review", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW ), handleMarkUnderReview)
// review = fundamental capability to participate in merchant application review.
// The specific-action permission (approve/reject/claim) stays as an additional
// gate on top — merchants_ops admins granted only e.g. discount/promo permissions
// via the individual AdminUserPermission mechanism must not be able to act here
// even though the merchant_ops role's pool includes these keys.
merchantRouter.post(
  "/applications/:id/approve",
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW),
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_APPROVE),
  handleApproveApplication,
)
merchantRouter.post(
  "/applications/:id/reject",
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW),
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REJECT),
  handleRejectApplication,
)
merchantRouter.post("/applications/:id/needs-revision", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW), handleMarkApplicationNeedsRevision)
merchantRouter.post(
  "/applications/:id/claim",
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW),
  requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_CLAIM),
  handleClaimApplication,
)
merchantRouter.post("/applications/:id/reassign", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REASSIGN), handleReassignApplication)
merchantRouter.post("/applications/:id/escalate", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_ESCALATE), handleEscalateApplication)
// ?for=escalate returns admins with RECEIVE_ESCALATION instead of REVIEW —
// gated on the base REVIEW permission since both dialogs need this list
// and neither necessarily implies the other.
merchantRouter.get("/applications/:id/eligible-reviewers", requirePermission(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW), handleListEligibleReviewTargets)

// Accounts
merchantRouter.get("/accounts", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_READ ), handleListMerchantAccounts)
// merchants:accounts:export already existed in the permission catalog and
// merchant_ops's pool (pre-provisioned, never wired to an actual endpoint
// until now) — its own dedicated permission, distinct from READ, matching
// its description ("Export merchant account data as CSV..."). Must be
// registered before "/accounts/:id".
merchantRouter.get("/accounts/export", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_EXPORT), handleExportMerchantAccountsCsv)
merchantRouter.get("/accounts/:id", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_READ), handleGetMerchantAccount)
merchantRouter.post("/accounts/:id/suspend", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_SUSPEND), handleSuspendMerchant)
merchantRouter.post("/accounts/:id/reinstate", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_REINSTATE), handleReinstateMerchant)
merchantRouter.post("/accounts/:id/ban", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_BAN), handleBanMerchant)
merchantRouter.post("/accounts/:id/unban", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_BAN), handleUnbanMerchant)

// Payout account verification — Roadmap Phase 1 (CLAUDE.md): the manual
// path that lets a merchant's payout account ever actually reach VERIFIED.
merchantRouter.post("/accounts/:id/payout-accounts/:accountId/verify", requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE), handleVerifyPayoutAccount)
merchantRouter.post("/accounts/:id/payout-accounts/:accountId/reject", requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE), handleRejectPayoutAccount)

// Merchant-level payout hold — CLAUDE.md #7. Designed, not enforced (no payout
// run exists to gate on yet); surfaced on the merchant detail page.
merchantRouter.post("/accounts/:id/payout-hold", requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE), handlePlacePayoutHold)
merchantRouter.delete("/accounts/:id/payout-hold", requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE), handleReleasePayoutHold)

// Commission rate — Roadmap Phase 2 (CLAUDE.md): always writes a
// MerchantCommissionRateHistory row alongside the live value.
merchantRouter.patch("/accounts/:id/commission-rate", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMMISSION_MANAGE), handleUpdateMerchantCommissionRate)
merchantRouter.get("/accounts/:id/commission-rate/history", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMMISSION_MANAGE), handleGetMerchantCommissionRateHistory)

//DOCUMENTS
merchantRouter.get("/documents/:id/signed-url", requirePermission(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW), handleGetDocumentSignedUrl)
merchantRouter.post("/documents/:id/approve", requirePermission(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW), handleApproveDocument)
merchantRouter.post("/documents/:id/reject", requirePermission(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW), handleRejectDocument)

// Compliance — cross-merchant expiry/missing-document visibility. Its own
// dedicated read permission (MERCHANTS_COMPLIANCE_READ) — viewing the
// compliance queue is gated separately from viewing the merchant directory
// in general, so an admin who can read accounts but wasn't given
// compliance visibility genuinely can't reach any of this.
merchantRouter.get("/compliance/expiring", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleGetExpiringDocuments)
merchantRouter.get("/compliance/expired", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleGetExpiredDocuments)
// Unified, filterable, paginated list behind /merchants/compliance — see
// getComplianceOverview for why this is a separate query rather than a
// wrapper around the two above.
merchantRouter.get("/compliance/overview", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleGetComplianceOverview)
// Roadmap VM-P2-01 (CLAUDE.md) — CSV export, same filters + permission as the overview.
merchantRouter.get("/compliance/export", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleExportComplianceIssuesCsv)

// Merchant-grouped view (compliance-ownership rework, CLAUDE.md) — one row
// per merchant on /merchants/compliance, driving to a per-merchant detail page.
// Same permission as the flat overview above — this is a different shape
// of the same data, not a different capability.
merchantRouter.get("/compliance/by-merchant", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleGetMerchantComplianceGroups)
merchantRouter.get("/compliance/merchant/:merchantId", requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ), handleGetMerchantComplianceDetail)

// Claim/escalate — the case workflow, modeled closely on the applications
// review workflow above. Both require base READ too (same "review is the
// fundamental capability" pattern as applications' REVIEW gate).
merchantRouter.post(
  "/compliance/cases/claim",
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ),
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_CLAIM),
  handleClaimComplianceCase,
)
merchantRouter.post(
  "/compliance/cases/escalate",
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ),
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_ESCALATE),
  handleEscalateComplianceCase,
)
merchantRouter.post(
  "/compliance/cases/reassign",
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ),
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_REASSIGN),
  handleReassignComplianceCase,
)
merchantRouter.get(
  "/compliance/cases/eligible-targets",
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ),
  handleListEligibleComplianceTargets,
)

// Waivers + notify — the phase-3 "act on a compliance issue" capabilities.
// Their own permission (MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), not folded
// into ACCOUNTS_SUSPEND — granting a waiver or notifying a merchant is its
// own auditable judgment call.
merchantRouter.post("/compliance/waivers", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), handleCreateComplianceWaiver)
merchantRouter.post("/compliance/waivers/:waiverId/revoke", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), handleRevokeComplianceWaiver)
merchantRouter.post("/compliance/notify", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), handleNotifyMerchantAboutComplianceIssue)
merchantRouter.post("/compliance/merchant/:merchantId/notify-payout", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), handleNotifyMerchantAboutMissingPayoutAccount)

// "Claim all" — the merchant-detail-page bulk convenience (see the
// merchant-grouped routes above); same CLAIM permission as a per-issue claim,
// each issue individually re-checked by claimComplianceCase.
merchantRouter.post(
  "/compliance/merchant/:merchantId/claim-all",
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_READ),
  requirePermission(AdminPermissions.MERCHANTS_COMPLIANCE_CLAIM),
  handleClaimAllComplianceIssuesForMerchant,
)

// Appeals — Roadmap VM-P1-04 (CLAUDE.md), brought to claim/escalate/
// reassign parity with compliance cases in a 2026-08-28 rework — see
// admin.merchant.appeal.service.ts's file-level comment.
merchantRouter.get("/appeals", requirePermission(AdminPermissions.MERCHANTS_APPEALS_READ), handleListAppeals)
// Must be registered before "/appeals/:id".
merchantRouter.get("/appeals/export", requirePermission(AdminPermissions.MERCHANTS_APPEALS_READ), handleExportAppealsCsv)
merchantRouter.get("/appeals/eligible-targets", requirePermission(AdminPermissions.MERCHANTS_APPEALS_READ), handleListEligibleAppealTargets)
merchantRouter.get("/appeals/:id", requirePermission(AdminPermissions.MERCHANTS_APPEALS_READ), handleGetAppeal)
merchantRouter.post("/appeals", requirePermission(AdminPermissions.MERCHANTS_APPEALS_MANAGE), handleLogAppeal)
merchantRouter.post("/appeals/:id/claim", requirePermission(AdminPermissions.MERCHANTS_APPEALS_CLAIM), handleClaimAppeal)
merchantRouter.post("/appeals/:id/escalate", requirePermission(AdminPermissions.MERCHANTS_APPEALS_ESCALATE), handleEscalateAppeal)
merchantRouter.post("/appeals/:id/reassign", requirePermission(AdminPermissions.MERCHANTS_APPEALS_REASSIGN), handleReassignAppeal)
merchantRouter.patch("/appeals/:id/resolve", requirePermission(AdminPermissions.MERCHANTS_APPEALS_MANAGE), handleResolveAppeal)

// Public-profile moderation — deliberately simple, no claim/escalate
// machinery, direct approve/reject-with-reason (unlike Appeals, which
// gained a full claim/escalate/reassign workflow in a 2026-08-28 rework —
// see admin.merchant.appeal.service.ts). Profile flags are a single fast
// binary verdict on an auto-detected issue, not a multi-step
// investigation — see admin.merchantProfile.service.ts's file comment.
//* Meals — /merchants/meals/* is owned by the meals module (mealsAdminRouter),
//* mounted AHEAD of this router in routes/v1/index.ts.

//* Discounts — merchant-authored offers. Oversight only: merchants self-serve
//* their own promotions, and what an admin gets here is visibility and a stop
//* button. finance:discounts:create is deliberately NOT used — it describes
//* platform-funded campaigns, which are deferred, and borrowing it for someone
//* else's offer would misrepresent what it grants.
//* Scope is enforced per call in the service, on the MERCHANT's country.
const DISCOUNTS_READ = requirePermission(AdminPermissions.FINANCE_DISCOUNTS_READ)
const DISCOUNTS_STOP = requirePermission(AdminPermissions.FINANCE_DISCOUNTS_DEACTIVATE)

merchantRouter.get("/discounts", DISCOUNTS_READ, handleListDiscounts)
merchantRouter.get("/discounts/:discountId", DISCOUNTS_READ, handleGetDiscount)
merchantRouter.get("/discounts/:discountId/detail", DISCOUNTS_READ, handleGetDiscountDetail)
merchantRouter.post("/discounts/:discountId/suspend", DISCOUNTS_STOP, handleSuspendDiscount)
merchantRouter.delete("/discounts/:discountId/suspend", DISCOUNTS_STOP, handleLiftSuspension)

merchantRouter.get("/profiles", requirePermission(AdminPermissions.MERCHANTS_PROFILES_READ), handleListMerchantProfiles)
// Must be registered before "/profiles/:merchantId".
merchantRouter.get("/profiles/export", requirePermission(AdminPermissions.MERCHANTS_PROFILES_READ), handleExportMerchantProfilesCsv)
merchantRouter.get("/profiles/:merchantId", requirePermission(AdminPermissions.MERCHANTS_PROFILES_READ), handleGetMerchantProfileForAdmin)
merchantRouter.post("/profiles/:merchantId/approve", requirePermission(AdminPermissions.MERCHANTS_PROFILES_MODERATE), handleApproveMerchantProfile)
merchantRouter.post("/profiles/:merchantId/reject", requirePermission(AdminPermissions.MERCHANTS_PROFILES_MODERATE), handleRejectMerchantProfile)

// Outlet moderation — Roadmap "Admin-side outlet moderation" (CLAUDE.md).
// Review resolves a merchant-side flag (approve/reject); suspend/reinstate/
// ban/unban is the operational lifecycle, independent of review.
merchantRouter.get("/outlets", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleListOutlets)
// Must be registered before "/outlets/:outletId".
merchantRouter.get("/outlets/export", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleExportOutletsCsv)
merchantRouter.get("/outlets/:outletId", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletForAdmin)
merchantRouter.post("/outlets/:outletId/approve", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleApproveOutlet)
merchantRouter.post("/outlets/:outletId/reject", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleRejectOutlet)
merchantRouter.post("/outlets/:outletId/suspend", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleSuspendOutlet)
merchantRouter.post("/outlets/:outletId/reinstate", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleReinstateOutlet)
merchantRouter.post("/outlets/:outletId/ban", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleBanOutlet)
merchantRouter.post("/outlets/:outletId/unban", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleUnbanOutlet)

//* OUTLET-scoped documents — review (approve / send back for revision).
merchantRouter.get("/outlets/:outletId/documents", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletDocuments)
merchantRouter.get("/outlet-documents/:documentId/signed-url", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletDocumentSignedUrl)
merchantRouter.post("/outlet-documents/:documentId/approve", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleApproveOutletDocument)
merchantRouter.post("/outlet-documents/:documentId/reject", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_MODERATE), handleRejectOutletDocument)

//* Outlet premises inspections — the meal-plan-eligibility gate.
merchantRouter.get("/outlet-inspections", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleListInspections)
merchantRouter.get("/outlet-inspections/:inspectionId", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetInspection)
merchantRouter.post("/outlet-inspections/:inspectionId/start", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleStartInspection)
merchantRouter.post("/outlet-inspections/:inspectionId/record", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleRecordInspection)
merchantRouter.post("/outlet-inspections/:inspectionId/cancel", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleCancelInspection)
merchantRouter.post("/outlet-inspections/:inspectionId/photos/presign", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handlePresignInspectionPhoto)
merchantRouter.post("/outlet-inspections/:inspectionId/photos", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleAttachInspectionPhotos)
merchantRouter.get("/outlets/:outletId/inspections", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletInspections)
merchantRouter.post("/outlets/:outletId/inspections", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleScheduleInspection)
merchantRouter.post("/outlets/:outletId/inspections/waive", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_INSPECT), handleWaiveInspection)

export default merchantRouter