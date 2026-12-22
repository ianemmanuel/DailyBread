import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission, requireAnyPermission } from "@/modules/admin/middleware"
import {
  handleListDiscounts,
  handleGetDiscount,
  handleGetDiscountDetail,
  handleSuspendDiscount,
  handleLiftSuspension,
} from "../../controllers/admin.discount.controller"
import {
  handleGetMerchantAccountOperations,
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
  handleListMerchantProfiles,
  handleExportMerchantProfilesCsv,
  handleGetMerchantProfileForAdmin,
} from "../../controllers/admin.merchantProfile.controller"
import {
  handleListOutlets,
  handleExportOutletsCsv,
  handleGetOutletForAdmin,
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

//* Applications (merchant and outlet), their review, appeals and operating
//* formats are the Go backend's (merchant PLAN Part 2), routed by the gateway.

// Accounts
// The directory (list, export, one account) is the Go backend's; this is the
// Compliance and Finance slice the ERP merges into its account page.
merchantRouter.get("/accounts/:id/operations", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_READ), handleGetMerchantAccountOperations)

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

// Public-profile moderation — deliberately simple, no claim/escalate
// machinery, direct approve/reject-with-reason. Profile flags are a single fast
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

// Outlet review (approve/reject) and the profile review are the Go backend's
// (merchant PLAN 1.7, 1.8), routed by the gateway.
// Outlet moderation — Roadmap "Admin-side outlet moderation" (CLAUDE.md).
// Review resolves a merchant-side flag (approve/reject). The operational
// lifecycle (suspend/reinstate/ban(=decommission)/unban/activate) and the
// merchant account's suspend/reinstate/ban/unban are the Go backend's
// (merchant PLAN 1.6, 1.8), routed to it by the gateway.
merchantRouter.get("/outlets", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleListOutlets)
// Must be registered before "/outlets/:outletId".
merchantRouter.get("/outlets/export", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleExportOutletsCsv)
merchantRouter.get("/outlets/:outletId", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletForAdmin)

//* OUTLET-scoped documents — review (approve / send back for revision). Either
//* key opens the route; the service requires the one for the document's owner
//* (an outlet's: MERCHANTS_OUTLETS_*; an application's: OUTLET_APPLICATIONS_*).
merchantRouter.get("/outlets/:outletId/documents", requirePermission(AdminPermissions.MERCHANTS_OUTLETS_READ), handleGetOutletDocuments)
merchantRouter.get("/outlet-documents/:documentId/signed-url", requireAnyPermission([AdminPermissions.MERCHANTS_OUTLETS_READ, AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ]), handleGetOutletDocumentSignedUrl)
merchantRouter.post("/outlet-documents/:documentId/approve", requireAnyPermission([AdminPermissions.MERCHANTS_OUTLETS_MODERATE, AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW]), handleApproveOutletDocument)
merchantRouter.post("/outlet-documents/:documentId/reject", requireAnyPermission([AdminPermissions.MERCHANTS_OUTLETS_MODERATE, AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW]), handleRejectOutletDocument)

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