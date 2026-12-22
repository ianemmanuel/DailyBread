/*
 * Merchant Management — the module's public surface (ADR-0005).
 *
 * Other modules import from here, never from merchant/services/*. Mostly
 * resolution (readiness, presenters, document requirements). One is a command,
 * exported on purpose because another capability's change must re-derive
 * merchant state: an outlet-document verdict re-derives clearance
 * (recomputeOutletClearance). Outlet geography is the Go backend's (slice 9):
 * nothing here resolves zones any more.
 */

export { getMerchantGoLiveStatus, signProfileMediaUrls } from "./services/merchant.profile.service"
export { getOutletGoLiveStatus, getOutletMealPlanReadiness } from "./services/merchant.outlet.service"
export { presentPayoutAccount } from "./services/merchant.payoutPresentation"
export {
  getAllowedDocumentTypes,
  assertAllRequiredDocumentsApproved,
  getOutletDocumentRequirements,
} from "./services/merchant.document.service"
export { REQUIRED_APPLICATION_FIELDS } from "./schemas/merchant.application.schema"
export { recomputeOutletClearance, holdOutletClearance } from "./services/merchant.outletDocument.service"
