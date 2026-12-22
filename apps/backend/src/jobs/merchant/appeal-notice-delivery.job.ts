import cron from "node-cron"
import { z } from "zod"
import { prisma, AdminScopeType, type AdminNotificationType } from "@repo/db"
import { AdminPermissions } from "@repo/types/enums"
import { runSingleFlight } from "@/jobs/singleFlight"
import { logger } from "@/lib/pino/logger"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"
import { createAdminNotification } from "@/modules/admin/services/admin.notification.service"

const cronLog = logger.child({ module: "appeal-notice-delivery" })

/*
 * TEMPORARY MIGRATION BRIDGE (merchant PLAN 2.6), the twin of
 * profile-flag-delivery.job.ts: the Go backend decides that an appeal was
 * escalated, sat unclaimed or was resolved, and writes a
 * merchant.appeal.notice outbox message in the same transaction. The admin
 * notification table is still Express's, so this job turns each message into
 * in-app notifications and records it in ProfileFlagDelivery (keyed by the
 * outbox message id), claimed BEFORE notifying: at most once.
 */
export const APPEAL_NOTICE_TOPIC = "merchant.appeal.notice"
const BATCH = 50
const MAX_AGE_MS = 7 * 24 * 60 * 60 * 1000

const payload = z.object({
  appealId        : z.string(),
  event           : z.enum(["escalated", "stale_unclaimed", "resolved"]),
  countryId       : z.string(),
  subjectName     : z.string(),
  outcome         : z.string().optional(),
  recipientAdminId: z.string().optional(),
})
type Notice = z.infer<typeof payload>

export interface PendingNotice { id: string; payload: unknown }
export interface NoticeText { type: AdminNotificationType; title: string; message: string }

/** What an admin is told. */
export function appealNoticeText(n: Notice): NoticeText {
  const who = n.subjectName || "A merchant"
  switch (n.event) {
    case "escalated":
      return { type: "APPEAL_ESCALATED", title: "Appeal escalated", message: `${who}'s appeal was escalated and is waiting in the open pool.` }
    case "stale_unclaimed":
      return { type: "APPEAL_STALE_UNCLAIMED", title: "Appeal unclaimed", message: `${who}'s appeal has sat unclaimed for over 24 hours.` }
    case "resolved": {
      const upheld = n.outcome === "UPHELD"
      return {
        type   : "APPEAL_RESOLVED",
        title  : upheld ? "Appeal upheld" : "Appeal overturned",
        message: upheld ? `${who}'s appeal was reviewed: the original decision stands.` : `${who}'s appeal was reviewed: the original decision was reversed.`,
      }
    }
  }
}

export interface AppealNoticeDeps {
  pending(since: Date, limit: number): Promise<PendingNotice[]>
  /** True when this call recorded the delivery; false when another run already had. */
  claim(outboxMessageId: string): Promise<boolean>
  /** The admins of the country who effectively hold the key. */
  holders(permission: string, countryId: string): Promise<string[]>
  notify(adminUserId: string, text: NoticeText, appealId: string): Promise<void>
  now(): Date
}

export async function deliverAppealNotices(deps: AppealNoticeDeps): Promise<{ delivered: number; skipped: number }> {
  const rows = await deps.pending(new Date(deps.now().getTime() - MAX_AGE_MS), BATCH)
  let delivered = 0, skipped = 0
  for (const row of rows) {
    const parsed = payload.safeParse(row.payload)
    if (!(await deps.claim(row.id))) { skipped++; continue }
    if (!parsed.success) {
      cronLog.error({ outboxMessageId: row.id }, "Appeal notice outside the contract; not delivered")
      skipped++
      continue
    }
    const n = parsed.data
    const to = n.event === "resolved"
      ? (n.recipientAdminId ? [n.recipientAdminId] : [])
      : await deps.holders(n.event === "escalated"
        ? AdminPermissions.MERCHANTS_APPEALS_RECEIVE_ESCALATION
        : AdminPermissions.MERCHANTS_APPEALS_RECEIVE_STALE_ALERT, n.countryId)
    const text = appealNoticeText(n)
    await Promise.all(to.map((id) => deps.notify(id, text, n.appealId)))
    delivered++
  }
  return { delivered, skipped }
}

const prismaDeps: AppealNoticeDeps = {
  async pending(since, limit) {
    return prisma.$queryRaw<PendingNotice[]>`
      SELECT o."id", o."payload"
      FROM "OutboxMessage" o
      WHERE o."topic" = ${APPEAL_NOTICE_TOPIC} AND o."createdAt" > ${since}
        AND NOT EXISTS (SELECT 1 FROM "ProfileFlagDelivery" d WHERE d."outboxMessageId" = o."id")
      ORDER BY o."createdAt" ASC
      LIMIT ${limit}`
  },
  async claim(outboxMessageId) {
    const n = await prisma.$executeRaw`
      INSERT INTO "ProfileFlagDelivery" ("outboxMessageId") VALUES (${outboxMessageId}) ON CONFLICT DO NOTHING`
    return n === 1
  },
  async holders(permission, countryId) {
    const rows = await prisma.adminUser.findMany({
      where : { AND: [effectivelyHoldsWhere(permission as never), { scopes: { some: { scopeType: AdminScopeType.COUNTRY, countryId } } }] },
      select: { id: true },
    })
    return rows.map((r) => r.id)
  },
  async notify(adminUserId, text, appealId) {
    await createAdminNotification({ adminUserId, ...text, metadata: { appealId } })
  },
  now: () => new Date(),
}

export function startAppealNoticeDeliveryCron(): ReturnType<typeof cron.schedule> {
  return cron.schedule("* * * * *", () => runSingleFlight("appeal-notice-delivery", async () => {
    try {
      const r = await deliverAppealNotices(prismaDeps)
      if (r.delivered || r.skipped) cronLog.info(r, "Appeal notices delivered")
    } catch (err) {
      cronLog.error({ err }, "Appeal notice delivery failed")
    }
  }))
}
