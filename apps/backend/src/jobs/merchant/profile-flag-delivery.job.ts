import cron from "node-cron"
import { z } from "zod"
import { prisma } from "@repo/db"
import { runSingleFlight } from "@/jobs/singleFlight"
import { logger } from "@/lib/pino/logger"
import { notifyAdminsProfileFlagged } from "@/lib/moderation/profile-flag-notify"
import type { ModerationFlag } from "@/lib/moderation/types"

const cronLog = logger.child({ module: "profile-flag-delivery" })

/*
 * TEMPORARY MIGRATION BRIDGE (merchant PLAN 1.7).
 *
 * The Go backend owns the decision that a merchant profile is flagged; it
 * writes the merchant.profile.flagged outbox message in the same transaction as
 * the profile. It must not write Express's notification tables, and Express
 * cannot acknowledge Go's outbox, so this job turns each message into the
 * existing admin fan-out (in-app + email) and remembers which it has done in
 * ProfileFlagDelivery (Express-owned; nothing else writes it).
 *
 * At most once: the delivery row is claimed BEFORE notifying, so a crash or a
 * mailer failure loses one notification rather than sending admins duplicates
 * (the profile stays FLAGGED and the 24 h stale-flag sweep still reminds them).
 * The delay is the cron interval. This whole file goes when the fan-out moves
 * to Go.
 */

export const PROFILE_FLAGGED_TOPIC = "merchant.profile.flagged"
const BATCH = 50
/** Older messages are not delivered late: the stale-flag sweep covers them. */
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const payload = z.object({
  merchantId  : z.string(),
  merchantName: z.string(),
  countryId   : z.string(),
  displayName : z.string(),
  flags       : z.array(z.object({ field: z.string(), reason: z.string(), match: z.string().optional() })),
  context     : z.enum(["created", "updated"]),
})

export interface PendingFlag { id: string; payload: unknown }

export interface ProfileFlagDeliveryDeps {
  pending(since: Date, limit: number): Promise<PendingFlag[]>
  /** True when this call recorded the delivery; false when another run already had. */
  claim(outboxMessageId: string): Promise<boolean>
  notify: typeof notifyAdminsProfileFlagged
  now(): Date
}

export async function deliverProfileFlags(deps: ProfileFlagDeliveryDeps): Promise<{ delivered: number; skipped: number }> {
  const rows = await deps.pending(new Date(deps.now().getTime() - MAX_AGE_MS), BATCH)
  let delivered = 0, skipped = 0
  for (const row of rows) {
    const parsed = payload.safeParse(row.payload)
    // A malformed message is claimed so it is not retried forever, and logged.
    if (!(await deps.claim(row.id))) { skipped++; continue }
    if (!parsed.success) {
      cronLog.error({ outboxMessageId: row.id }, "Profile flag message outside the contract; not delivered")
      skipped++
      continue
    }
    await deps.notify({ ...parsed.data, flags: parsed.data.flags as ModerationFlag[] })
    delivered++
  }
  return { delivered, skipped }
}

const prismaDeps: ProfileFlagDeliveryDeps = {
  async pending(since, limit) {
    return prisma.$queryRaw<PendingFlag[]>`
      SELECT o."id", o."payload"
      FROM "OutboxMessage" o
      WHERE o."topic" = ${PROFILE_FLAGGED_TOPIC} AND o."createdAt" > ${since}
        AND NOT EXISTS (SELECT 1 FROM "ProfileFlagDelivery" d WHERE d."outboxMessageId" = o."id")
      ORDER BY o."createdAt" ASC
      LIMIT ${limit}`
  },
  async claim(outboxMessageId) {
    const n = await prisma.$executeRaw`
      INSERT INTO "ProfileFlagDelivery" ("outboxMessageId") VALUES (${outboxMessageId}) ON CONFLICT DO NOTHING`
    return n === 1
  },
  notify: notifyAdminsProfileFlagged,
  now: () => new Date(),
}

export function startProfileFlagDeliveryCron(): ReturnType<typeof cron.schedule> {
  return cron.schedule("* * * * *", () => runSingleFlight("profile-flag-delivery", async () => {
    try {
      const r = await deliverProfileFlags(prismaDeps)
      if (r.delivered || r.skipped) cronLog.info(r, "Profile flag notifications delivered")
    } catch (err) {
      cronLog.error({ err }, "Profile flag delivery failed")
    }
  }))
}
