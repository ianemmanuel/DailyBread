import type { MerchantContext, MerchantSessionData } from "@repo/types/backend"

/**
 * Pure transform — no DB call. Everything here was already loaded by
 * loadMerchantContext and lives on req.merchant by the time this runs.
 * Mirrors buildAdminSession() in the admin module exactly.
 *
 * `goLiveStatus` is left null here on purpose — it needs a DB call
 * (getMerchantGoLiveStatus) and so is attached by the controller, the same
 * way admin.session.controller.ts attaches hasOpenComplianceIssues outside
 * its pure buildAdminSession transform.
 */
export function buildMerchantSessionResponse(merchant: MerchantContext): MerchantSessionData {
  return {
    state        : merchant.state,
    merchantUser   : merchant.user,
    application  : merchant.application,
    merchantAccount: merchant.account,
    goLiveStatus : null,
  }
}