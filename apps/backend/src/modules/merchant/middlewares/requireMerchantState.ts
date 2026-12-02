import { Request, Response, NextFunction } from "express"
import type { MerchantRequest, MerchantLifecycleState } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"

/*
 * STEP 3 — gate a specific route behind one or more allowed lifecycle
 * states. Synchronous — reads req.merchant.state, no DB call. Mirrors
 * requirePermission() in the admin module.
 *
 *   router.post("/menu", requireMerchantState("ACTIVE"), handler)
 */
export function requireMerchantState(...allowed: MerchantLifecycleState[]) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const { merchant } = req as MerchantRequest

    if (!merchant) {
      return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "MISSING_MERCHANT_CONTEXT"))
    }

    if (!allowed.includes(merchant.state)) {
      return next(new ApiError(
        HttpStatus.FORBIDDEN,
        "This action isn't available for your account's current state",
        "INVALID_MERCHANT_STATE",
      ))
    }

    next()
  }
}