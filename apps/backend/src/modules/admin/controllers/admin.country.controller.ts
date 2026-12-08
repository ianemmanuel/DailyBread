
import { RequestHandler }  from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import {
    getCountryMerchantSnapshot,
    getMerchantOnboardingLeaderboard,
    getCityOutletLeaderboard,
    listCitiesForCountry,
} from "../services/admin.country.service"
import { ApiError } from "@/middleware/error"

export const handleListCities: RequestHandler = async (req, res, next) => {
    try {
        const { adminScope } = req as unknown as AdminRequest
        const { countryRef } = req.params as { countryRef: string }
        const { page, pageSize, status, search, sort, dir } = req.query as {
          page?: string; pageSize?: string; status?: string; search?: string
          sort?: string; dir?: string
        }

        if (status && status !== "ACTIVE" && status !== "INACTIVE") {
          throw new ApiError(400, "status must be 'ACTIVE' or 'INACTIVE'", "INVALID_STATUS")
        }
        if (sort && sort !== "name" && sort !== "status" && sort !== "outletCount") {
          throw new ApiError(400, "sort must be 'name', 'status', or 'outletCount'", "INVALID_SORT")
        }

        const data = await listCitiesForCountry(countryRef, adminScope, {
          page    : page ? Number(page) : undefined,
          pageSize: pageSize ? Number(pageSize) : undefined,
          status  : status as "ACTIVE" | "INACTIVE" | undefined,
          search,
          sort    : sort as "name" | "status" | "outletCount" | undefined,
          dir     : dir === "desc" ? "desc" : "asc",
        })
        return sendSuccess(res, data, "Cities fetched")
    } catch (err) { next(err) }
}

export const handleGetMerchantOnboardingLeaderboard: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { quarter } = req.query as { quarter?: string }

    if (quarter && quarter !== "current" && quarter !== "previous") {
      throw new ApiError(400, "quarter must be 'current' or 'previous'", "INVALID_QUARTER")
    }

    const data = await getMerchantOnboardingLeaderboard(adminScope, quarter as "current" | "previous" | undefined)
    return sendSuccess(res, data, "Onboarding leaderboard fetched")
  } catch (err) { next(err) }
}

export const handleGetCityOutletLeaderboard: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { countryRef } = req.params as { countryRef: string }
    const data = await getCityOutletLeaderboard(countryRef, adminScope)
    return sendSuccess(res, data, "City leaderboard fetched")
  } catch (err) { next(err) }
}

export const handleGetCountryMerchantSnapshot: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    // Route param is :countryRef (see admin.country.routes.ts) — this used
    // to destructure a nonexistent `countrySlug`, so the snapshot call
    // always ran with `undefined` and 404'd before this fix.
    const { countryRef } = req.params as { countryRef: string }
    const snapshot = await getCountryMerchantSnapshot(countryRef, adminScope)
    return sendSuccess(res, snapshot, "Merchant snapshot fetched")
  } catch (err) { next(err) }
}