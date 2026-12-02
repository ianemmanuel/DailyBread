import { MerchantApplicationStatus } from "@repo/db"
import { ApiError } from "@/errors/ApiError"

/*
  * The only two states a merchant is allowed to write into. Everything
  * past SUBMITTED is either an admin-owned business record or a
  * terminal state — never editable directly by the merchant again.
*/

export const EDITABLE_APPLICATION_STATUSES: MerchantApplicationStatus[] = [
  MerchantApplicationStatus.DRAFT,
  MerchantApplicationStatus.NEEDS_REVISION,
]

export function ensureApplicationEditable(status: MerchantApplicationStatus) {
  if (!EDITABLE_APPLICATION_STATUSES.includes(status)) {
    throw new ApiError(
      403,
      "This application cannot be edited at its current stage",
      "APPLICATION_NOT_EDITABLE"
    )
  }
}

/*
 * Country/merchant type changes are destructive (they invalidate every
 * uploaded document) and, deliberately, a stricter gate than ordinary
 * field edits: only allowed pre-review (DRAFT). A merchant mid-revision
 * changing their fundamental country/merchant-type would invalidate
 * everything a reviewer already looked at — treated as a support/admin
 * action, not merchant self-service.
 */
export function ensureScopeChangeAllowed(status: MerchantApplicationStatus) {
  if (status !== MerchantApplicationStatus.DRAFT) {
    throw new ApiError(
      403,
      "Country and merchant type can only be changed while your application is in draft. Contact support if you need to change these after a review.",
      "SCOPE_CHANGE_NOT_ALLOWED",
    )
  }
}