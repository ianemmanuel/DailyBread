import { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { ApiError } from "@/errors/ApiError"
import { getMerchantAccountOperations, approveDocument, rejectDocument } from "../services/admin.merchant.service"

//* Merchant documents

export const handleApproveDocument: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope, adminPermissions } = req as unknown as AdminRequest
    const { id } = req.params as { id: string }

    const result = await approveDocument(id, adminUser.id, adminScope, adminPermissions)
    return sendSuccess(res, result, "Document approved")
  } catch (err) { next(err) }
}

export const handleRejectDocument: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope, adminPermissions } = req as unknown as AdminRequest
    const { id } = req.params as { id: string }
    const { rejectionReason, revisionNotes } = req.body

    if (!rejectionReason) {
      throw new ApiError(400, "rejectionReason is required", "MISSING_FIELDS")
    }

    const result = await rejectDocument(
      id,
      rejectionReason,
      revisionNotes,
      adminUser.id,
      adminScope,
      adminPermissions,
    )
    return sendSuccess(res, result, "Document rejected")
  } catch (err) { next(err) }
}

//* Merchant accounts

//* GET /accounts/:id/operations — an account's Compliance and Finance slice.
//* The directory itself (list, export, the account's own data) is the Go backend's.
export const handleGetMerchantAccountOperations: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope, adminPermissions } = req as unknown as AdminRequest
    const { id }   = req.params as { id: string }
    const slice    = await getMerchantAccountOperations(id, adminScope, adminPermissions)
    return sendSuccess(res, slice, "Merchant account operations fetched")
  } catch (err) { next(err) }
}
