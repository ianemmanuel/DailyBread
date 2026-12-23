/*
 * Merchant Management — the module's public surface (ADR-0005).
 *
 * Other modules import from here, never from merchant/services/*. Resolution
 * only (readiness, presenters). Outlet geography is the Go backend's (slice 9),
 * and so are documents and compliance (PLAN Part 3).
 */

export { getMerchantGoLiveStatus, signProfileMediaUrls } from "./services/merchant.profile.service"
export { getOutletGoLiveStatus, getOutletMealPlanReadiness } from "./services/merchant.outlet.service"
export { presentPayoutAccount } from "./services/merchant.payoutPresentation"
