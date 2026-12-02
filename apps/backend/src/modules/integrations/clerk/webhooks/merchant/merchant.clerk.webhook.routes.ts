import { Router } from "express"
import { handleMerchantClerkWebhook } from "./merchant.clerk.webhook.controller"

const router: Router = Router()


router.post("/", handleMerchantClerkWebhook)

export default router