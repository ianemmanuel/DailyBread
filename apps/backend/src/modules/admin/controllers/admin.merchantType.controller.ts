import type { RequestHandler } from "express"
import type { AdminRequest } from "@repo/types/backend"
import { sendSuccess } from "@/helpers/api-response/response"
import { ApiError } from "@/middleware/error"
import {
  listMerchantTypes,
  getMerchantType,
  createMerchantType,
  updateMerchantType,
  activateMerchantType,
  deactivateMerchantType,
  listMerchantTypesForCountry,
  assignMerchantTypeToCountry,
  removeMerchantTypeFromCountry,
  getMerchantTypeStats,
  getMerchantTypeAdoption,
} from "../services/admin.merchantType.service"
import type { MerchantTypeStatus } from "@repo/db"

export const handleListMerchantTypes: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { page, pageSize, search, status, countryId } = req.query

    const data = await listMerchantTypes(adminScope, {
      page     : page     ? parseInt(page as string) : undefined,
      pageSize : pageSize ? parseInt(pageSize as string) : undefined,
      search   : search   as string | undefined,
      status   : status   as MerchantTypeStatus | undefined,
      countryId: countryId as string | undefined,
    })
    return sendSuccess(res, data, "Merchant types fetched")
  } catch (err) { next(err) }
}

export const handleGetMerchantTypeAdoption: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { countryId, limit } = req.query
    const data = await getMerchantTypeAdoption(adminScope, {
      countryId: countryId as string | undefined,
      limit    : limit ? parseInt(limit as string) : undefined,
    })
    return sendSuccess(res, data, "Merchant type adoption fetched")
  } catch (err) { next(err) }
}

export const handleGetMerchantTypeStats: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { merchantTypeId } = req.params as { merchantTypeId: string }
    const data = await getMerchantTypeStats(merchantTypeId, adminScope)
    return sendSuccess(res, data, "Merchant type stats fetched")
  } catch (err) { next(err) }
}

export const handleGetMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { merchantTypeId } = req.params as { merchantTypeId: string }
    const data = await getMerchantType(merchantTypeId, adminScope)
    return sendSuccess(res, data, "Merchant type fetched")
  } catch (err) { next(err) }
}

export const handleCreateMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { name, description } = req.body as { name?: string; description?: string }

    if (!name?.trim()) throw new ApiError(400, "name is required", "MISSING_FIELDS")

    const data = await createMerchantType({ name: name.trim(), description }, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type created", 201)
  } catch (err) { next(err) }
}

export const handleUpdateMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantTypeId } = req.params as { merchantTypeId: string }
    const { name, description } = req.body as { name?: string; description?: string }

    const data = await updateMerchantType(merchantTypeId, { name, description }, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type updated")
  } catch (err) { next(err) }
}

export const handleActivateMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantTypeId } = req.params as { merchantTypeId: string }
    const data = await activateMerchantType(merchantTypeId, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type activated")
  } catch (err) { next(err) }
}

export const handleDeactivateMerchantType: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { merchantTypeId } = req.params as { merchantTypeId: string }
    const data = await deactivateMerchantType(merchantTypeId, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type deactivated")
  } catch (err) { next(err) }
}

//* ─── Country associations ───────────────────────────────────────────────

export const handleListMerchantTypesForCountry: RequestHandler = async (req, res, next) => {
  try {
    const { adminScope } = req as unknown as AdminRequest
    const { countryRef } = req.params as { countryRef: string }
    const data = await listMerchantTypesForCountry(countryRef, adminScope)
    return sendSuccess(res, data, "Country merchant types fetched")
  } catch (err) { next(err) }
}

export const handleAssignMerchantTypeToCountry: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { countryRef } = req.params as { countryRef: string }
    const { merchantTypeId } = req.body as { merchantTypeId?: string }

    if (!merchantTypeId?.trim()) throw new ApiError(400, "merchantTypeId is required", "MISSING_FIELDS")

    const data = await assignMerchantTypeToCountry(merchantTypeId, countryRef, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type assigned to country", 201)
  } catch (err) { next(err) }
}

export const handleRemoveMerchantTypeFromCountry: RequestHandler = async (req, res, next) => {
  try {
    const { adminUser, adminScope } = req as unknown as AdminRequest
    const { countryRef, merchantTypeId } = req.params as { countryRef: string; merchantTypeId: string }

    const data = await removeMerchantTypeFromCountry(merchantTypeId, countryRef, adminUser.id, adminScope)
    return sendSuccess(res, data, "Merchant type removed from country")
  } catch (err) { next(err) }
}
