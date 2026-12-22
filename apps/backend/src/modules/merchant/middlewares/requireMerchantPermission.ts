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

/** Whether the request's member reaches the outlet. */
export function memberCoversOutlet(req: Request, outletId: string): boolean {
  const member = (req as MerchantRequest).merchant?.member
  if (!member) return false
  return member.outletScope === "ALL" || member.outletIds.includes(outletId)
}

/** The outlets a RESTRICTED member reaches, or null for every outlet. */
export function memberOutletFilter(req: Request): string[] | null {
  const member = (req as MerchantRequest).merchant?.member
  if (!member) return []
  return member.outletScope === "ALL" ? null : member.outletIds
}

/** A member who reaches every outlet; otherwise the permission refusal (the action is merchant-wide). */
export function requireAllOutlets(req: Request, _res: Response, next: NextFunction) {
  const member = (req as MerchantRequest).merchant?.member
  if (member?.outletScope === "ALL") return next()
  next(new ApiError(HttpStatus.FORBIDDEN, "Your role does not allow this action.", "MERCHANT_PERMISSION_DENIED"))
}

/** The permission, on the outlet named by the route's `param`. */
export function requireOutletPermission(permission: MerchantPermission, param = "id") {
  const gate = requireMerchantPermission(permission)
  return (req: Request, res: Response, next: NextFunction) => {
    gate(req, res, (err?: unknown) => {
      if (err) return next(err)
      const outletId = String((req.params as Record<string, string>)[param] ?? "")
      if (!memberCoversOutlet(req, outletId)) {
        return next(new ApiError(HttpStatus.NOT_FOUND, "Outlet not found", "NOT_FOUND"))
      }
      next()
    })
  }
}
