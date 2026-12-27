import type { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { listMenusForAdmin, getMenuForAdmin } from "../services/menus.service"
import { getReasonsForAction, getMealReasonLibrary, getMealReasonDetail } from "../services/reasons.service"

// ─── Menus: READ ONLY ────────────────────────────────────────────────────────

//* GET /admin/v1/merchants/meals/menus?merchantId=&outletId=
export const handleListMenusForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const menus = await listMenusForAdmin(adminScope, { merchantId: req.query.merchantId, outletId: req.query.outletId })
    return sendSuccess(res, menus, "Menus fetched")
  } catch (err) { next(err) }
}

//* GET /admin/v1/merchants/meals/menus/:menuId
export const handleGetMenuForAdmin: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    return sendSuccess(res, await getMenuForAdmin(req.params.menuId!, adminScope), "Menu fetched")
  } catch (err) { next(err) }
}

// ─── Reasons ─────────────────────────────────────────────────────────────────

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
