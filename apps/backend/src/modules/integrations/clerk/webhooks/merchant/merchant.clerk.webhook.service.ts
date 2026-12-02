import { prisma }  from "@repo/db"
import { Request } from "express"
import {
  verifyWebhookRequest,
  extractPrimaryEmail,
  normalizeEmail,
  WEBHOOK_EVENTS,
} from "../shared/clerk.webhook.utils"



/*
 * Processes an inbound webhook from the Merchant Clerk application.
 *
 * Supported events:
 *   • user.created — a merchant user has signed up (self-service, not invite-only)
 *   • user.deleted — a merchant user account was removed
 *
 * Merchant signup model differs from admin: merchants self-register.
 * The upsert pattern handles Svix retries safely (idempotent by design).
 */
export async function processMerchantClerkWebhook(req: Request): Promise<void> {
  const secret = process.env.CLERK_MERCHANT_WEBHOOK_SECRET

  if (!secret) {
    throw new Error("[webhook:merchant] CLERK_MERCHANT_WEBHOOK_SECRET is not set")
  }

  const event = verifyWebhookRequest(req, secret)

  switch (event.type) {
    case WEBHOOK_EVENTS.USER_CREATED:
      return handleMerchantUserCreated(event.data)

    case WEBHOOK_EVENTS.USER_DELETED:
      return handleMerchantUserDeleted(event.data.id)

    default:
      return
  }
}

async function handleMerchantUserCreated(data: any): Promise<void> {
  const clerkId  = data.id as string
  const rawEmail = extractPrimaryEmail(data)

  if (!clerkId || !rawEmail) {
    // Logged with the raw payload so a real recurrence (as opposed to a
    // one-off malformed test event from the Clerk dashboard) can be
    // root-caused from the exact shape Clerk actually sent.
    console.error("[webhook:merchant] user.created payload missing id or primary email:", JSON.stringify(data))
    throw new Error("[webhook:merchant] user.created payload missing id or primary email")
  }

  const email = normalizeEmail(rawEmail)

  // Merchants self-register — upsert is correct here.
  // update: {} is intentional — we don't overwrite anything on retry.
  await prisma.merchantUser.upsert({
    where : { externalAuthId: clerkId },
    update: {},
    create: { externalAuthId: clerkId, email },
  })

  console.info(`[webhook:merchant] Created/confirmed merchant user: ${email}`)
}


async function handleMerchantUserDeleted(clerkId: string): Promise<void> {
  if (!clerkId) {
    console.warn("[webhook:merchant] user.deleted received with no clerkId — ignoring")
    return
  }

  const result = await prisma.merchantUser.updateMany({
    where: { externalAuthId: clerkId },
    data : { isActive: false },   // adjust field name to match your MerchantUser model
  })

  if (result.count === 0) {
    console.info(`[webhook:merchant] user.deleted for ${clerkId} — no DB row found, ignoring`)
    return
  }

  console.info(`[webhook:merchant] Deactivated merchant user with clerkId: ${clerkId}`)
}