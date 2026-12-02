import cron from "node-cron"
import { runSingleFlight } from "@/jobs/singleFlight"
import { prisma, DocumentStatus } from "@repo/db"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { SYSTEM_USER_ID } from "@/constants/system"
import { DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS } from "@/constants/merchant"

const cronLog = logger.child({ module: "document-expiry-cron" })

// ─── Mark past-due merchant documents as expired ─────────────────────────────
// Runs every DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS. Finds every MerchantDocument
// still APPROVED whose expiryDate has passed and flips it to EXPIRED.
//
// This is detection/flagging only — see the compliance recon decision that
// automatic merchant suspension on document expiry is explicitly out of scope
// for now. Nothing here touches MerchantAccount.status.
//
// Flips both MerchantDocument and OutletDocument APPROVED → EXPIRED once
// expiryDate has passed. This is detection/flagging only — the automatic
// consequences (auto-suspending an OUTLET whose CRITICAL document expired
// past grace, sending merchant reminders) live in outlet-compliance.job.ts,
// which runs right after this one reads the fresh EXPIRED rows.
//
// Idempotent by construction: the WHERE clause only ever matches documents
// that are still APPROVED, so a document already flipped to EXPIRED by a
// previous run (or concurrently) simply won't match again. Uses expiryDate
// as stored (UTC) — expiry is a calendar-day concept but the ~6h run
// interval means timezone edge cases resolve within one cycle, which is
// precise enough for a "needs human review" flag, not a hard cutoff.
//
// Registered in bootstrap/externalServices.ts; each tick is single-flight.

export function startDocumentExpiryCron(): ReturnType<typeof cron.schedule> {
  const cronExpression = `0 */${DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS} * * *`

  const task = cron.schedule(cronExpression, () => runSingleFlight("document-expiry", async () => {
    try {
      const now = new Date()

      const newlyExpired = await prisma.merchantDocument.findMany({
        where : { status: DocumentStatus.APPROVED, expiryDate: { lt: now }, supersededAt: null },
        select: { id: true, merchantId: true, documentTypeId: true },
      })

      if (newlyExpired.length > 0) {
        await prisma.merchantDocument.updateMany({
          where: { id: { in: newlyExpired.map((d) => d.id) } },
          data : { status: DocumentStatus.EXPIRED },
        })
      }

      // One audit entry per document — these are real state changes an
      // admin should be able to trace, same as any other status change in
      // this module, just system-actuated (SYSTEM_USER_ID) rather than
      // admin-actuated. Fire-and-forget, matching auditService's convention
      // elsewhere (never blocks the mutation it's logging).
      for (const doc of newlyExpired) {
        auditService.log({
          adminUserId: SYSTEM_USER_ID,
          action     : "merchant_document.expired",
          entityType : "MerchantDocument",
          entityId   : doc.id,
          changes    : { before: { status: "APPROVED" }, after: { status: "EXPIRED" } },
          metadata   : { merchantId: doc.merchantId, documentTypeId: doc.documentTypeId, source: "document-expiry-cron" },
        })
      }

      // ── Outlet documents ─────────────────────────────────────────────
      const newlyExpiredOutlet = await prisma.outletDocument.findMany({
        where : { status: DocumentStatus.APPROVED, expiryDate: { lt: now }, supersededAt: null },
        select: { id: true, outletId: true, documentTypeId: true },
      })
      if (newlyExpiredOutlet.length > 0) {
        await prisma.outletDocument.updateMany({
          where: { id: { in: newlyExpiredOutlet.map((d) => d.id) } },
          data : { status: DocumentStatus.EXPIRED },
        })
        for (const doc of newlyExpiredOutlet) {
          auditService.log({
            adminUserId: SYSTEM_USER_ID,
            action     : "outlet_document.expired",
            entityType : "OutletDocument",
            entityId   : doc.id,
            changes    : { before: { status: "APPROVED" }, after: { status: "EXPIRED" } },
            metadata   : { outletId: doc.outletId, documentTypeId: doc.documentTypeId, source: "document-expiry-cron" },
          })
        }
      }

      cronLog.info(
        { merchant: newlyExpired.length, outlet: newlyExpiredOutlet.length, at: now.toISOString() },
        "Marked documents expired",
      )
    } catch (err) {
      // Never let a cron failure crash the process — log and continue
      cronLog.error({ err }, "document-expiry-cron failed")
    }
  }))

  cronLog.info(
    { expression: cronExpression, intervalHours: DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS },
    "Document expiry cron scheduled",
  )

  return task
}
