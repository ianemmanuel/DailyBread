import { Request, Response, NextFunction } from "express"
import { AdminUserStatus } from "@repo/db"
import type { AdminRequest } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { logger } from "@/lib/pino/logger"

const authLog = logger.child({ module: "auth:check-active" })

/*
 * STEP 3 — Enforce that the admin account is in an active state.
 * Checks status enum for precise error messages per state.
 */
export async function checkIsActive(req: Request, _res: Response, next: NextFunction) {
  const { adminUser } = req as AdminRequest

  if (!adminUser) {
    return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "UNAUTHORIZED"))
  }

  switch (adminUser.status as AdminUserStatus) {
    case AdminUserStatus.active:
      break

    case AdminUserStatus.suspended:
      authLog.warn({ adminUserId: adminUser.id }, "Blocked request — account suspended")
      return next(new ApiError(
        HttpStatus.FORBIDDEN,
        "This account has been suspended. Contact your administrator.",
        "ACCOUNT_SUSPENDED",
      ))

    case AdminUserStatus.deactivated:
      authLog.warn({ adminUserId: adminUser.id }, "Blocked request — account deactivated")
      return next(new ApiError(
        HttpStatus.FORBIDDEN,
        "This account has been deactivated. Contact your administrator.",
        "ACCOUNT_DEACTIVATED",
      ))

    case AdminUserStatus.pending:
    case AdminUserStatus.invited:
    default:
      authLog.warn({ adminUserId: adminUser.id, status: adminUser.status }, "Blocked request — account not activated")
      return next(new ApiError(
        HttpStatus.FORBIDDEN,
        "This account has not been activated yet.",
        "ACCOUNT_NOT_ACTIVATED",
      ))
  }

  // lastSeenAt is the Go backend's since the 8F-2 cutover (throttled, never
  // bumps updatedAt; Go ADR-0002 §3.5). Express no longer writes it.
  next()
}