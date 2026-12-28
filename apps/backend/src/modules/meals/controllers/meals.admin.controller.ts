import type { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { getReasonsForAction, getMealReasonLibrary, getMealReasonDetail } from "../services/reasons.service"

//* GET /admin/v1/merchants/meals/reasons?action=&countryId=
export const handleReasonsForAction: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope, adminPermissions } = req as unknown as AdminRequest
    return sendSuccess(res, await getReasonsForAction(req.query.action, req.query.countryId, adminScope, adminPermissions), "Reasons fetched")
  } catch (err) { next(err) }
}

//* GET /admin/v1/merchants/meals/reasons/library
export const handleReasonLibrary: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope, adminPermissions } = req as unknown as AdminRequest
    return sendSuccess(res, await getMealReasonLibrary(adminScope, adminPermissions, {
      page    : req.query.page ? Number(req.query.page) : undefined,
      pageSize: req.query.pageSize ? Number(req.query.pageSize) : undefined,
    }), "Reason library fetched")
  } catch (err) { next(err) }
}

//* GET /admin/v1/merchants/meals/reasons/library/:id
export const handleReasonDetail: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope, adminPermissions } = req as unknown as AdminRequest
    return sendSuccess(res, await getMealReasonDetail(req.params.id!, adminScope, adminPermissions), "Reason fetched")
  } catch (err) { next(err) }
}
