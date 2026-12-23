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
  handleGetMerchantAccountOperations,
  handleNotifyMerchantAboutMissingPayoutAccount,
} from "../../controllers/admin.merchant.controller"
import { handleVerifyPayoutAccount, handleRejectPayoutAccount, handlePlacePayoutHold, handleReleasePayoutHold } from "../../controllers/admin.merchant.payout.controller"
import { handleUpdateMerchantCommissionRate, handleGetMerchantCommissionRateHistory } from "../../controllers/admin.merchant.commission.controller"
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

 
const merchantRouter: Router = Router()

//* Applications (merchant and outlet), their review, appeals and operating
//* formats are the Go backend's (merchant PLAN Part 2), routed by the gateway.
//* So are documents, compliance (cases, waivers, notices) and inspections, of
//* merchants, outlets and applications (Part 3).

// Accounts
// The directory (list, export, one account) is the Go backend's; this is the
// Finance slice the ERP shows beside it.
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

// Finance's reminder to add a payout account, at the URL it always had: the
// gateway sends every other /compliance path to the Go backend.
merchantRouter.post("/compliance/merchant/:merchantId/notify-payout", requirePermission(AdminPermissions.MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE), handleNotifyMerchantAboutMissingPayoutAccount)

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

export default merchantRouter