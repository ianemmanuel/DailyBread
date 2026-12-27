import { Request, Response, NextFunction } from "express"
import type { MerchantRequest } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { hasPermission, type MerchantPermission, type MerchantRole } from "../access/permissions"

/*
 * Role gates for the merchant routes Express still serves (merchant PLAN 1.3),
 * the same refusals as the Go backend's merchant gate: 403
 * MERCHANT_PERMISSION_DENIED for a role that may not, 404 for an outlet
 * outside the member's scope (indistinguishable from someone else's).
 * Mount after requireMerchantState: these assume the login acts for a
 * merchant.
 */
export function requireMerchantPermission(permission: MerchantPermission) {
  return (req: Request, _res: Response, next: NextFunction) => {
    const member = (req as MerchantRequest).merchant?.member
    if (!member) {
      // No merchant yet (an applicant): the state refusal the ACTIVE gate gives.
      return next(new ApiError(
        HttpStatus.FORBIDDEN,
        "This action isn't available for your account's current state",
        "INVALID_MERCHANT_STATE",
      ))
    }
    if (!hasPermission(member.role as MerchantRole, permission)) {
      return next(new ApiError(HttpStatus.FORBIDDEN, "Your role does not allow this action.", "MERCHANT_PERMISSION_DENIED"))
    }
    next()
  }
}

/** `read` for GET/HEAD, `manage` for every other method. */
export function requireReadOrManage(read: MerchantPermission, manage: MerchantPermission) {
  const r = requireMerchantPermission(read)
  const m = requireMerchantPermission(manage)
  return (req: Request, res: Response, next: NextFunction) =>
    (req.method === "GET" || req.method === "HEAD" ? r : m)(req, res, next)
}
