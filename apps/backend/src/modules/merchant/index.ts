/*
 * Merchant Management — the module's public surface (ADR-0005).
 *
 * Other modules import from here, never from merchant/services/*. Resolution
 * only (presenters). Outlets, documents, compliance, readiness and trading are
 * the Go backend's (PLAN Parts 1-4); what customers may be offered is asked of
 * it through lib/outlets.
 */

export { signProfileMediaUrls } from "./services/merchant.profile.service"
export { maskedDetails, presentPayoutAccountForAdmin, presentPayoutDecision } from "./services/merchant.payoutPresentation"
