import { Router } from "express"
import { AdminPermissions } from "@repo/types/enums"
import { requirePermission } from "@/modules/admin/middleware"
import {
  handleListOutletsForFinance,
  handleListCitiesForFinance,
  handleListMerchantPayoutAccounts,
  handleGetMerchantPayoutAccountForReview,
  handleFinanceVerifyPayoutAccount,
  handleFinanceRejectPayoutAccount,
  handleGetPayoutAccountAudit,
  handleDeactivatePayoutAccount,
  handleFlagPayoutAccount,
  handleClaimPayoutReview,
  handleReleasePayoutReview,
  handleEscalatePayoutReview,
  handleReassignPayoutReview,
  handleListPayoutReviewTargets,
} from "../../controllers/admin.finance.controller"

const financeRouter: Router = Router()

// Both gated on FINANCE_REPORTS_READ only — deliberately decoupled from
// MERCHANTS_OUTLETS_READ/SETTINGS_GEOGRAPHY_READ, see admin.finance.service.ts.
financeRouter.get("/outlets", requirePermission(AdminPermissions.FINANCE_REPORTS_READ), handleListOutletsForFinance)
financeRouter.get("/cities", requirePermission(AdminPermissions.FINANCE_REPORTS_READ), handleListCitiesForFinance)

// Merchant payout accounts — the Finance-domain operational verification queue
// (Finance → Merchant Payout Accounts). READ = FINANCE_PAYOUTS_READ (the
// finance role holds it); verify/reject reuse the existing
// MERCHANTS_PAYOUT_ACCOUNTS_MANAGE gate + service path so there is exactly one
// action + one audit trail regardless of which page it's triggered from.
// Scope (country) is enforced in the service WHERE clause, never a param.
financeRouter.get(
  "/payout-accounts",
  requirePermission(AdminPermissions.FINANCE_PAYOUTS_READ),
  handleListMerchantPayoutAccounts,
)
financeRouter.get(
  "/payout-accounts/:accountId",
  requirePermission(AdminPermissions.FINANCE_PAYOUTS_READ),
  handleGetMerchantPayoutAccountForReview,
)
financeRouter.post(
  "/payout-accounts/:accountId/verify",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE),
  handleFinanceVerifyPayoutAccount,
)
financeRouter.post(
  "/payout-accounts/:accountId/reject",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE),
  handleFinanceRejectPayoutAccount,
)
// Once a verification is final, reject is the wrong tool — it would record a
// completed verification as having failed. These two replace it: take the
// account out of service, or ask a senior in-country reviewer to look again
// without touching the merchant's ability to be paid.
financeRouter.get(
  "/payout-accounts/:accountId/audit",
  requirePermission(AdminPermissions.FINANCE_PAYOUTS_READ),
  handleGetPayoutAccountAudit,
)
financeRouter.post(
  "/payout-accounts/:accountId/deactivate",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE),
  handleDeactivatePayoutAccount,
)
financeRouter.post(
  "/payout-accounts/:accountId/flag",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE),
  handleFlagPayoutAccount,
)

// Review workflow — claim before deciding, escalate to the open in-country
// pool, or reassign to a named admin. Same permission split and the same two
// distinct hand-offs the application/appeal queues use.
financeRouter.post(
  "/payout-accounts/:accountId/claim",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_CLAIM),
  handleClaimPayoutReview,
)
financeRouter.post(
  "/payout-accounts/:accountId/release",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_CLAIM),
  handleReleasePayoutReview,
)
financeRouter.post(
  "/payout-accounts/:accountId/escalate",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_ESCALATE),
  handleEscalatePayoutReview,
)
financeRouter.post(
  "/payout-accounts/:accountId/reassign",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_REASSIGN),
  handleReassignPayoutReview,
)
financeRouter.get(
  "/payout-accounts/:accountId/eligible-targets",
  requirePermission(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_REASSIGN),
  handleListPayoutReviewTargets,
)

export default financeRouter
