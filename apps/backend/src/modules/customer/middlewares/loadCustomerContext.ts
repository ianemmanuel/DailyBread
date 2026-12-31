import { Request, Response, NextFunction } from "express"
import { prisma, ConsumerStatus } from "@repo/db"
import type { AuthenticatedCustomerRequest, CustomerRequest } from "@repo/types/backend"

import { env } from "@/env"
import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"
import { logger } from "@/lib/pino/logger"

const authLog = logger.child({ module: "auth:customer" })

/*
 * What a suspended customer is told: that they are, and who to ask. Never why:
 * the reason is internal, so it is not even read here. Word for word the Go
 * backend's (its iam/internal/realms/customer, ErrSuspended).
 */
export function suspendedMessage(supportEmail: string | undefined): string {
  return "Your DailyBread account is suspended. If you think this is a mistake, " +
    `contact ${supportEmail || "DailyBread support"}.`
}

/*
 * STEP 2 (REQUIRED) — the customer's own account.
 *
 * One indexed read on clerkId. Deliberately does NOT load addresses: those are
 * a specific endpoint's concern, not universal request context, and paying for
 * them on every request would be the same mistake loadMerchantContext avoids by
 * not loading outlet counts.
 *
 * A SUSPENDED customer is refused rather than let through carrying a flag.
 * There is no equivalent of the merchant's "a banned merchant still needs to see
 * that they are banned" case — a customer has no dashboard, and their account
 * page is not somewhere they need to reach while suspended.
 */
export async function loadCustomerContext(req: Request, _res: Response, next: NextFunction) {
  const { customerClerkUserId } = req as AuthenticatedCustomerRequest

  if (!customerClerkUserId) {
    return next(new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "MISSING_CLERK_ID"))
  }

  const account = await prisma.consumerAccount.findUnique({
    where : { externalAuthId: customerClerkUserId },
    select: { id: true, status: true, deletedAt: true },
  })

  /*
   * A verified Clerk token with no row behind it means the signup webhook has
   * not landed yet (or was never wired). Svix normally delivers in well under a
   * second, but a customer who signs up and immediately calls the API can beat
   * it.
   *
   * 503 with its own code, deliberately not 401: nothing is wrong with their
   * credentials, the record simply is not there yet, so the client should retry
   * rather than bounce them back to a sign-in screen they just completed.
   */
  if (!account) {
    authLog.warn({ externalAuthId: customerClerkUserId }, "No consumer account for a verified customer token")
    return next(new ApiError(
      HttpStatus.SERVICE_UNAVAILABLE,
      "Your account is still being set up. Try again in a moment.",
      "CUSTOMER_ACCOUNT_PENDING",
    ))
  }

  if (account.status === ConsumerStatus.DELETED || account.deletedAt) {
    return next(new ApiError(HttpStatus.FORBIDDEN, "This account no longer exists.", "CUSTOMER_DELETED"))
  }

  if (account.status === ConsumerStatus.SUSPENDED) {
    authLog.warn({ consumerId: account.id }, "Blocked request — customer suspended")
    return next(new ApiError(
      HttpStatus.FORBIDDEN,
      suspendedMessage(env.CUSTOMER_SUPPORT_EMAIL),
      "CUSTOMER_SUSPENDED",
    ))
  }

  ;(req as CustomerRequest).customer = { id: account.id }
  next()
}
