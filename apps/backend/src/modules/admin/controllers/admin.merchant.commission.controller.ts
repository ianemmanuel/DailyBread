import { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { ApiError } from "@/errors/ApiError"
import { updateMerchantCommissionRate, getMerchantCommissionRateHistory } from "../services/admin.merchant.commission.service"

export const handleUpdateMerchantCommissionRate: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { id } = req.params as { id: string }
    // Basis points, not a percentage — the admin form converts on submit.
    const { newRateBps, reason } = req.body as { newRateBps?: number; reason?: string }

    if (typeof newRateBps !== "number") throw new ApiError(400, "newRateBps is required", "MISSING_FIELDS")

    const data = await updateMerchantCommissionRate(id, newRateBps, reason, adminUser.id, adminScope)
    return sendSuccess(res, data, "Commission rate updated")
  } catch (err) { next(err) }
}

export const handleGetMerchantCommissionRateHistory: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { id } = req.params as { id: string }

    const data = await getMerchantCommissionRateHistory(id, adminScope)
    return sendSuccess(res, data, "Commission rate history fetched")
  } catch (err) { next(err) }
}
