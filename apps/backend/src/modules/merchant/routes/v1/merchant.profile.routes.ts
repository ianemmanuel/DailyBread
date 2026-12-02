import { Router } from "express"
import { requireMerchantState } from "../../middlewares"
import {
  handleGetMerchantProfile,
  handleUpsertMerchantProfile,
  handleGetGoLiveStatus,
  handlePublishMerchantProfile,
  handleUnpublishMerchantProfile,
  handleGetMerchantFoodTags,
  handlePresignProfileMedia,
  handleDiscardProfileMedia,
} from "../../controllers/merchant.profile.controller"

const profileRouter: Router = Router()

//* /merchant/v1/profile — only meaningful once approved, same convention as
//* /account-documents.
profileRouter.use(requireMerchantState("ACTIVE"))

profileRouter.get ("/",              handleGetMerchantProfile)
profileRouter.put ("/",              handleUpsertMerchantProfile)
profileRouter.get ("/go-live-status", handleGetGoLiveStatus)

//* The cuisines / dietary tags this merchant's country has switched on.
profileRouter.get ("/food-tags",     handleGetMerchantFoodTags)

//* Profile images. Same presign → PUT to R2 → submit the key pipeline as
//* application documents and payout proofs; the backend never sees the bytes.
profileRouter.post  ("/media/presign", handlePresignProfileMedia)
profileRouter.delete("/media",         handleDiscardProfileMedia)
profileRouter.post("/publish",       handlePublishMerchantProfile)
profileRouter.post("/unpublish",     handleUnpublishMerchantProfile)

export default profileRouter
