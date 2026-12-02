import { Request, Response, NextFunction } from "express"
import { getMerchantAccount } from "@/helpers/auth/merchantAuth"
import { ApiError } from "@/middleware/error"
import { sendSuccess } from "@/helpers/api-response/response"
import {
  getMerchantProfile,
  upsertMerchantProfile,
  getMerchantGoLiveStatus,
  publishMerchantProfile,
  unpublishMerchantProfile,
} from "../services/merchant.profile.service"
import { presignProfileMediaUpload, discardProfileMedia } from "../services/merchant.profileMedia.service"
import { getMerchantFoodTagOptions } from "../services/merchant.foodTags"
import type { UpsertMerchantProfileRequest } from "@repo/types/backend"

export const handleGetMerchantProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const profile = await getMerchantProfile(auth.merchantAccount.id)
    return sendSuccess(res, profile, "Profile fetched")
  } catch (err) { next(err) }
}

export const handleUpsertMerchantProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    /*
     * Destructured field-by-field on purpose: a full-form save writing
     * `...req.body` straight through would let a client set any column on the
     * row, including isPublished and the moderation fields. Every new field
     * has to be added here deliberately — the same reason the payout
     * controller's omission of `proofDocument` was a real bug rather than a
     * style issue.
     */
    const {
      displayName, tagline, description, story,
      logoStorageKey, coverStorageKey,
      publicEmail, publicPhone, website, socialLinks,
      primaryCuisineId, cuisineIds, dietaryTagIds, foundedYear,
    } = req.body

    if (!displayName) throw new ApiError(400, "displayName is required", "MISSING_FIELDS")

    const input: UpsertMerchantProfileRequest = {
      displayName, tagline, description, story,
      logoStorageKey, coverStorageKey,
      publicEmail, publicPhone, website, socialLinks,
      primaryCuisineId, cuisineIds, dietaryTagIds, foundedYear,
    }

    const profile = await upsertMerchantProfile(auth.merchantAccount.id, input)
    return sendSuccess(res, profile, "Profile saved")
  } catch (err) { next(err) }
}

export const handleGetGoLiveStatus = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const status = await getMerchantGoLiveStatus(auth.merchantAccount.id)
    return sendSuccess(res, status, "Go-live status fetched")
  } catch (err) { next(err) }
}

export const handlePublishMerchantProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const profile = await publishMerchantProfile(auth.merchantAccount.id)
    return sendSuccess(res, profile, "You're live!")
  } catch (err) { next(err) }
}

export const handleUnpublishMerchantProfile = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const profile = await unpublishMerchantProfile(auth.merchantAccount.id)
    return sendSuccess(res, profile, "Profile unpublished")
  } catch (err) { next(err) }
}

//* GET /merchant/v1/profile/food-tags — the cuisines and dietary tags this
//* merchant's country has switched on, plus the selection caps.
export const handleGetMerchantFoodTags = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const options = await getMerchantFoodTagOptions(auth.merchantAccount.countryId)
    return sendSuccess(res, options, "Food tags fetched")
  } catch (err) { next(err) }
}

//* POST /merchant/v1/profile/media/presign — Body: { kind, contentType, fileSize }
export const handlePresignProfileMedia = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const { kind, contentType, fileSize } = req.body as { kind?: unknown; contentType?: unknown; fileSize?: unknown }

    const result = await presignProfileMediaUpload(auth.merchantAccount.id, {
      kind,
      contentType: typeof contentType === "string" ? contentType : "",
      fileSize   : Number(fileSize),
    })
    return sendSuccess(res, result, "Upload URL generated")
  } catch (err) { next(err) }
}

//* DELETE /merchant/v1/profile/media — Body: { storageKey }
//* Removes an uploaded image the merchant discarded before saving, so an
//* abandoned upload doesn't linger in the bucket forever.
export const handleDiscardProfileMedia = async (req: Request, res: Response, next: NextFunction) => {
  try {
    const auth = await getMerchantAccount(req)
    const { storageKey } = req.body as { storageKey?: unknown }

    await discardProfileMedia(auth.merchantAccount.id, storageKey)
    return sendSuccess(res, { discarded: true }, "Image removed")
  } catch (err) { next(err) }
}
