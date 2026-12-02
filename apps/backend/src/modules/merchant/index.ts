/*
 * Merchant Management — the module's public surface (ADR-0005).
 *
 * Other modules import from here, never from merchant/services/*. Mostly
 * resolution (readiness, presenters, document requirements). Two are commands,
 * exported on purpose because another capability's change must re-derive
 * merchant state: a city/zone edit re-places outlets (recomputeOutletZonesForCity),
 * an outlet-document verdict re-derives clearance (recomputeOutletClearance).
 */

export { getMerchantGoLiveStatus, signProfileMediaUrls } from "./services/merchant.profile.service"
export { getOutletGoLiveStatus, getOutletMealPlanReadiness } from "./services/merchant.outlet.service"
export { describePlacement, zoneCoverageStatus } from "./services/merchant.placement"
export { presentPayoutAccount } from "./services/merchant.payoutPresentation"
export {
  getAllowedDocumentTypes,
  assertAllRequiredDocumentsApproved,
  getOutletDocumentRequirements,
} from "./services/merchant.document.service"
export { REQUIRED_APPLICATION_FIELDS } from "./schemas/merchant.application.schema"
export { resolveCapabilitiesForPoint, recomputeOutletZonesForCity } from "./services/merchant.geography.service"
export { recomputeOutletClearance } from "./services/merchant.outletDocument.service"
