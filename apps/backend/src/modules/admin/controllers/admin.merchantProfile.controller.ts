import type { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import type { ProfileReviewStatus } from "@repo/db"
import { sendSuccess } from "@/helpers/api-response/response"
import { ApiError } from "@/middleware/error"
import {
  listMerchantProfiles,
  exportMerchantProfilesCsv,
  getMerchantProfileForAdmin,
  approveMerchantProfile,
  rejectMerchantProfile,
} from "../services/admin.merchantProfile.service"

export const handleListMerchantProfiles: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { status, country, search, page, pageSize } = req.query as Record<string, string>

    const data = await listMerchantProfiles(adminScope, {
      status     : status as ProfileReviewStatus | undefined,
      countrySlug: country,
      search,
      page    : page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    })
    return sendSuccess(res, data, "Merchant profiles fetched")
  } catch (err) { next(err) }
}

export const handleExportMerchantProfilesCsv: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { status, country, search } = req.query as Record<string, string>

    const csv = await exportMerchantProfilesCsv(adminScope, {
      status     : status as ProfileReviewStatus | undefined,
      countrySlug: country,
      search,
    })
    res.setHeader("Content-Type", "text/csv; charset=utf-8")
    res.setHeader("Content-Disposition", `attachment; filename="merchant-profiles-${new Date().toISOString().slice(0, 10)}.csv"`)
    return res.status(200).send(csv)
  } catch (err) { next(err) }
}

export const handleGetMerchantProfileForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { merchantId } = req.params as { merchantId: string }
    const data = await getMerchantProfileForAdmin(merchantId, adminScope)
    return sendSuccess(res, data, "Merchant profile fetched")
  } catch (err) { next(err) }
}

export const handleApproveMerchantProfile: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantId } = req.params as { merchantId: string }
    const data = await approveMerchantProfile(merchantId, adminUser.id, adminScope)
    return sendSuccess(res, data, "Profile approved")
  } catch (err) { next(err) }
}

export const handleRejectMerchantProfile: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantId } = req.params as { merchantId: string }
    const { reason } = req.body as { reason?: string }
    if (!reason?.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")

    const data = await rejectMerchantProfile(merchantId, reason, adminUser.id, adminScope)
    return sendSuccess(res, data, "Profile rejected")
  } catch (err) { next(err) }
}
