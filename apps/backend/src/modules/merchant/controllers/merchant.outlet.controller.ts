import { Request, Response, NextFunction } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { memberOutletFilter } from "../middlewares"
import { ApiError } from "@/middleware/error"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  getOutlet,
  listOutlets,
  listOutletCities,
  deactivateOutlet,
  reactivateOutlet,
  closeOutletTemporarily,
  reopenOutlet,
  setOperatingHours,
} from "../services/merchant.outlet.service"

type idParam = { id: string }


//* GET all outlets for the authenticated merchant
export const handleListOutlets = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { search, status, cityId, page, pageSize } = req.query as Record<string, string>
    const outlets = await listOutlets(auth.merchantAccount.id, {
      search, status, cityId,
      outletIds: memberOutletFilter(req),
      page    : page ? Number(page) : undefined,
      pageSize: pageSize ? Number(pageSize) : undefined,
    })
    return sendSuccess(res, outlets, "Outlets fetched successfully")
  } catch (err) { 
      next(err) 
    }
}


//* GET a single outlet
export const handleGetOutlet = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const outlet = await getOutlet(auth.merchantAccount.id, id)
    return sendSuccess(res, outlet, "Outlet fetched successfully")
  } catch (err) { next(err) }
}


//* DEACTIVATE outlet (merchant-initiated, indefinite)
export const handleDeactivateOutlet = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as { id: string }
    const result = await deactivateOutlet(auth.merchantAccount.id, id)
    return sendSuccess(res, result, "Outlet deactivated successfully")
  } catch (err) { next(err) }
}


//* REACTIVATE outlet
export const handleReactivateOutlet = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const result = await reactivateOutlet(auth.merchantAccount.id, id)
    return sendSuccess(res, result, "Outlet reactivated successfully")
  } catch (err) { next(err) }
}


//* TEMPORARILY CLOSE outlet (max 7 days)
export const handleCloseOutletTemporarily = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id }       = req.params as idParam
    const { reopenAt } = req.body

    if (!reopenAt) throw new ApiError(400, "reopenAt is required", "MISSING_FIELDS")

    const reopenDate = new Date(reopenAt)
    if (isNaN(reopenDate.getTime())) {
      throw new ApiError(400, "reopenAt must be a valid ISO date", "INVALID_DATE")
    }

    const result = await closeOutletTemporarily(auth.merchantAccount.id, id, reopenDate)
    return sendSuccess(res, result, "Outlet temporarily closed")
  } catch (err) { next(err) }
}


//* REOPEN outlet early (cancel temporary closure)
export const handleReopenOutlet = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id } = req.params as idParam
    const result = await reopenOutlet(auth.merchantAccount.id, id)
    return sendSuccess(res, result, "Outlet reopened successfully")
  } catch (err) { next(err) }
}


//* SET operating hours for an outlet
export const handleSetOperatingHours = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)

    const { id }    = req.params as idParam
    const { hours } = req.body

    // Shape is validated in the service (validateOperatingHours), which returns
    // a message naming the offending day and field — casting the body to
    // OperatingHoursEntry[] here only hid that it might not be one.
    const result = await setOperatingHours(auth.merchantAccount.id, id, hours)
    return sendSuccess(res, result, "Operating hours updated successfully")
  } catch (err) { next(err) }
}

//* GET the distinct cities this merchant has outlets in — powers the list
//* page's city filter without a second full outlet fetch.
export const handleListOutletCities = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const cities = await listOutletCities(auth.merchantAccount.id, memberOutletFilter(req))
    return sendSuccess(res, cities, "Outlet cities fetched")
  } catch (err) { next(err) }
}