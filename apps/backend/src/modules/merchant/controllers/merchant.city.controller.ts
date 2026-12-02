import { Request, Response, NextFunction } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  listActiveCitiesForMerchant,
  getCityCoverageForMerchant,
  previewOutletPlacement,
} from "../services/merchant.city.service"

//* GET /merchant/v1/cities — active cities in the merchant's registered country
export const handleListCities = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const cities = await listActiveCitiesForMerchant(auth.merchantAccount.id)
    return sendSuccess(res, cities, "Cities fetched")
  } catch (err) { next(err) }
}

//* GET /merchant/v1/cities/:cityId/coverage — boundary + coverage areas for the
//* outlet location map. One read per city selection.
export const handleGetCityCoverage = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const coverage = await getCityCoverageForMerchant(auth.merchantAccount.id, req.params.cityId as string)
    return sendSuccess(res, coverage, "Coverage fetched")
  } catch (err) { next(err) }
}

//* GET /merchant/v1/cities/:cityId/placement?latitude=&longitude=
//* What one candidate pin means. A read — called as the merchant drags the
//* marker, records nothing.
export const handleGetOutletPlacement = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const placement = await previewOutletPlacement(
      auth.merchantAccount.id,
      req.params.cityId as string,
      Number(req.query.latitude),
      Number(req.query.longitude),
    )
    return sendSuccess(res, placement, "Placement resolved")
  } catch (err) { next(err) }
}
