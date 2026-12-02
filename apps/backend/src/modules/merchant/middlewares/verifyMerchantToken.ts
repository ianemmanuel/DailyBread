import { Request, Response, NextFunction } from "express"
import type { AuthenticatedMerchantRequest } from "@repo/types/backend"

import { verifyRequestToken, describeJwtFailure } from "@/lib/clerk"
import { extractBearerToken } from "@/lib/clerk/extractBearerToken"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { logger } from "@/lib/pino/logger"

const authLog = logger.child({ module: "auth:merchant" })

/*
 * STEP 1 of the merchant authorization chain — identity only.
 * Verifies the JWT came from the merchant Clerk instance and attaches
 * merchantClerkUserId. Everything else (MerchantUser record, application,
 * account, derived lifecycle state) is populated by loadMerchantContext,
 * which runs next.
 */
export async function verifyMerchantToken(req: Request, _res: Response, next: NextFunction) {
  const token = extractBearerToken(req)

  if (!token) {
    return next(new ApiError(HttpStatus.UNAUTHORIZED, "Missing or malformed token", "MISSING_TOKEN"))
  }

  try {
    const verified = await verifyRequestToken(req, token)

    if (verified.app !== "merchant") {
      authLog.warn({ app: verified.app }, "Token from wrong Clerk instance rejected")
      return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "INVALID_TOKEN"))
    }

    ;(req as AuthenticatedMerchantRequest).merchantClerkUserId = verified.clerkUserId
    next()
  } catch (err) {
    // Classified, never the token or its claims — see describeJwtFailure.
    authLog.warn({ path: req.originalUrl.split("?")[0], ...describeJwtFailure(err) }, "Token verification failed")
    next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "INVALID_TOKEN"))
  }
}