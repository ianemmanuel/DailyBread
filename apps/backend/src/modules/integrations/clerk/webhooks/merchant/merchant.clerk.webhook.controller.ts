import { Request, Response } from "express"
import { processMerchantClerkWebhook } from "./merchant.clerk.webhook.service"

export async function handleMerchantClerkWebhook(req: Request, res: Response) {
  try {
    await processMerchantClerkWebhook(req)
    return res.status(200).json({ received: true })
  } catch (err) {
    console.error("[webhook:merchant] Unhandled error:", err)
    return res.status(400).json({ error: "Webhook processing failed" })
  }
}