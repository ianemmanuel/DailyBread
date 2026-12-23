import { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { getMerchantAccountOperations, notifyMerchantAboutMissingPayoutAccount } from "../services/admin.merchant.service"

//* GET /accounts/:id/operations — an account's Finance slice. The directory,
//* the account's own data and its compliance are the Go backend's.
export const handleGetMerchantAccountOperations: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope, adminPermissions } = req as unknown as AdminRequest
    const { id }   = req.params as { id: string }
    const slice    = await getMerchantAccountOperations(id, adminScope, adminPermissions)
    return sendSuccess(res, slice, "Merchant account operations fetched")
  } catch (err) { next(err) }
}

//* POST /compliance/merchant/:merchantId/notify-payout
export const handleNotifyMerchantAboutMissingPayoutAccount: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantId } = req.params as { merchantId: string }
    const result = await notifyMerchantAboutMissingPayoutAccount(merchantId, adminUser.id, adminScope)
    return sendSuccess(res, result, result.sent ? "Merchant notified" : "Notification recorded (email not sent — SMTP not configured)")
  } catch (err) { next(err) }
}
