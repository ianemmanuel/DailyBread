import { Request } from "express"
import { prisma, type MerchantUser } from "@repo/db"
import type { MerchantRequest } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import { HttpStatus } from "@/constants/httpStatus"

/*
 * Business-data fetch, not identity resolution — identity/state (incl.
 * isDeleted/isActive/isBanned) is already established upstream by
 * merchantAuthChain (verifyMerchantToken + loadMerchantContext), which
 * populates req.merchant before any controller runs. This just resolves
 * the full MerchantUser row for req.merchant.user.id, since req.merchant.user
 * is deliberately a narrow request-context shape (no clerkId, etc.) and
 * some callers need the full row.
 */
export async function getMerchantUser(req: Request): Promise<MerchantUser> {
  const { merchant } = req as MerchantRequest

  if (!merchant) {
    throw new ApiError(HttpStatus.UNAUTHORIZED, "Unauthorized", "MISSING_MERCHANT_CONTEXT")
  }

  const merchantUser = await prisma.merchantUser.findUnique({
    where: { id: merchant.user.id },
  })

  if (!merchantUser) {
    throw new ApiError(HttpStatus.NOT_FOUND, "Merchant user not found", "MERCHANT_USER_NOT_FOUND")
  }

  return merchantUser
}

/*
 * @param merchantUser — pass this if the caller already resolved it
 * (e.g. via getMerchantUser earlier in the same request) to skip a
 * redundant lookup.
 */
export async function getMerchantApplication(req: Request, merchantUser?: MerchantUser) {
  const resolvedMerchantUser = merchantUser ?? await getMerchantUser(req)

  const application = await prisma.merchantApplication.findFirst({
    where  : { userId: resolvedMerchantUser.id },
    // The open application, else the latest (loadMerchantContext's rule).
    orderBy: { createdAt: "desc" },
  })

  if (!application) {
    throw new ApiError(HttpStatus.NOT_FOUND, "Merchant application not found", "MERCHANT_APPLICATION_NOT_FOUND")
  }

  return { merchantUser: resolvedMerchantUser, application }
} 

/**
 * @param merchantUser — pass this if the caller already resolved it
 * (e.g. via getMerchantUser earlier in the same request) to skip a
 * redundant lookup.
 */
export async function getMerchantAccount(req: Request, merchantUser?: MerchantUser) {
  const resolvedMerchantUser = merchantUser ?? await getMerchantUser(req)

  /*
   * The merchant the login acts for, as loadMerchantContext resolved it from
   * its ACTIVE membership (merchant PLAN 1.3) — never MerchantAccount.userId,
   * which still names the applicant after they were removed.
   */
  const actingId = (req as MerchantRequest).merchant?.account?.id
  const merchantAccount = actingId
    ? await prisma.merchantAccount.findFirst({ where: { id: actingId, deletedAt: null } })
    : null

  if (!merchantAccount) {
    throw new ApiError(HttpStatus.NOT_FOUND, "Merchant account not found", "MERCHANT_ACCOUNT_NOT_FOUND")
  }

  return { merchantUser: resolvedMerchantUser, merchantAccount }
}