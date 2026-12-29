import { S3Client } from "@aws-sdk/client-s3"
import cron from "node-cron"

import { env } from "@/env"
import { logger } from "@/lib/pino/logger"
import { startMerchantOpsNotificationsCron } from "@/jobs/merchant/merchant-ops-notifications.job"
import { startProfileFlagDeliveryCron } from "@/jobs/merchant/profile-flag-delivery.job"
import { startAppealNoticeDeliveryCron } from "@/jobs/merchant/appeal-notice-delivery.job"
import { registerProviderAdapters } from "@/modules/finance/providers/register-adapters"

let merchantOpsNotificationsCronTask: ReturnType<typeof cron.schedule> | undefined
let profileFlagDeliveryCronTask: ReturnType<typeof cron.schedule> | undefined
let appealNoticeDeliveryCronTask: ReturnType<typeof cron.schedule> | undefined

//* R2 client — construction is synchronous and doesn't touch the
//* network, so there's nothing to await. Kept as a singleton here so
//* every module that needs R2 imports the same client instead of
//* building its own (which is what usually causes "why is this env
//* var undefined" bugs mid-request).
export const r2Client = new S3Client({
  region: "auto",
  endpoint: env.R2_ENDPOINT,
  credentials: {
    accessKeyId: env.R2_ACCESS_KEY_ID,
    secretAccessKey: env.R2_SECRET_ACCESS_KEY,
  },
})

export async function initExternalServices() {
  logger.info({ bucket: env.R2_BUCKET_NAME }, "R2 client ready")

  //* Finance — register the concrete payment-provider adapters into the
  //* provider registry. The finance domain resolves a capability through
  //* the registry; it never instantiates a provider itself.
  registerProviderAdapters()

  //* Clerk: your merchant/admin secret keys and customer/courier JWKS
  //* URLs are already guaranteed present by env.ts. If you construct
  //* explicit Clerk backend clients (createClerkClient) per module
  //* anywhere in the codebase, move that construction here — that's
  //* what turns "bad Clerk key" into a boot-time failure instead of
  //* a 401 on the first authenticated request.

  //* Document expiry, enforcement and compliance cases are the Go backend's jobs (merchant PLAN Part 3).
  merchantOpsNotificationsCronTask = startMerchantOpsNotificationsCron()
  profileFlagDeliveryCronTask = startProfileFlagDeliveryCron()
  appealNoticeDeliveryCronTask = startAppealNoticeDeliveryCron()
}

//* Called from shutdown.ts so a scheduled job doesn't fire mid-shutdown
//* or hold the event loop open after server.close().
export function stopExternalServices() {
  merchantOpsNotificationsCronTask?.stop()
  profileFlagDeliveryCronTask?.stop()
  appealNoticeDeliveryCronTask?.stop()
}