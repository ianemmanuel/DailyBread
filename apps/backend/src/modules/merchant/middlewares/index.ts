import { verifyMerchantToken } from "./verifyMerchantToken"
import { loadMerchantContext } from "./loadMerchantContext"
import type { MerchantLifecycleState } from "@repo/types/backend"

export { verifyMerchantToken } from "./verifyMerchantToken"
export { loadMerchantContext } from "./loadMerchantContext"
export { requireMerchantState } from "./requireMerchantState"

/*
 * Every lifecycle state except BANNED — pass to requireMerchantState(...)
 * on any router that should stay reachable to a merchant regardless of
 * onboarding/account stage, but must still reject a banned identity.
 * (GET /auth/session deliberately does NOT use this — a banned merchant
 * still needs to be able to see that they're banned.)
 */
export const NON_BANNED_STATES: MerchantLifecycleState[] = [
  "NOT_STARTED",
  "DRAFT",
  "PENDING_REVIEW",
  "NEEDS_REVISION",
  "REJECTED",
  "ACTIVE",
  "SUSPENDED",
]

/*
 * The composed merchant authentication chain.
 *   verifyMerchantToken → loadMerchantContext
 *
 * Usage — spread into router.use():
 *   import { merchantAuthChain } from "../middleware"
 *   router.use(...merchantAuthChain)
 *
 * Then gate individual routes with requireMerchantState:
 *   router.post("/menu", requireMerchantState("ACTIVE"), handler)
 */
export const merchantAuthChain = [
  verifyMerchantToken,
  loadMerchantContext,
] as const
export {
  requireMerchantPermission,
  requireAllOutlets,
  requireOutletPermission,
  requireReadOrManage,
  memberCoversOutlet,
  memberOutletFilter,
} from "./requireMerchantPermission"
