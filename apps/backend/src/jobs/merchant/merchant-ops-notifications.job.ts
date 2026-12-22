import cron from "node-cron"
import { runSingleFlight } from "@/jobs/singleFlight"
import { prisma, GeoStatus, AdminUserStatus, AdminScopeType, ProfileReviewStatus } from "@repo/db"
import { AdminPermissions } from "@repo/types/enums"
import { logger } from "@/lib/pino/logger"
import { createAdminNotification } from "@/modules/admin/services/admin.notification.service"
import {
  DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS,
  PROFILE_STALE_NOTIFY_HOURS,
} from "@/constants/merchant"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"

const cronLog = logger.child({ module: "merchant-ops-notifications-cron" })

/*
 * Stale-flag sweep: any MerchantProfile still FLAGGED past
 * PROFILE_STALE_NOTIFY_HOURS gets an in-app AdminNotification to
 * MERCHANTS_PROFILES_MODERATE holders, country-scoped. Fires once per flag
 * (staleNotifiedAt, cleared by the next edit that recomputes the flags).
 *
 * The appeals half is the Go backend's (merchant PLAN 2.6); its notices arrive
 * through appeal-notice-delivery.job.ts.
 *
 * SETUP: call startMerchantOpsNotificationsCron() once when the server
 * starts, alongside the other merchant cron jobs.
 */

export function startMerchantOpsNotificationsCron(): ReturnType<typeof cron.schedule> {
  // Offset by 45 minutes from document-expiry's :00 and compliance-case-
  // sync's :15, so all three stay clear of each other.
  const cronExpression = `45 */${DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS} * * *`

  const task = cron.schedule(cronExpression, () => runSingleFlight("merchant-ops-notifications", async () => {
    try {
      const countries = await prisma.country.findMany({ where: { status: GeoStatus.ACTIVE }, select: { id: true } })

      let profilesNotified = 0
      const profileNotifyThreshold = new Date(Date.now() - PROFILE_STALE_NOTIFY_HOURS * 60 * 60 * 1000)

      for (const { id: countryId } of countries) {
        const staleProfiles = await prisma.merchantProfile.findMany({
          where : {
            reviewStatus  : ProfileReviewStatus.FLAGGED,
            staleNotifiedAt: null,
            flaggedAt     : { lt: profileNotifyThreshold },
            merchantAccount : { countryId, deletedAt: null },
          },
          select: { id: true, merchantAccountId: true, flaggedAt: true, merchantAccount: { select: { legalBusinessName: true } } },
        })

        if (staleProfiles.length > 0) {
          const recipients = await prisma.adminUser.findMany({
            where : {
              ...effectivelyHoldsWhere(AdminPermissions.MERCHANTS_PROFILES_MODERATE),
              scopes     : { some: { scopeType: AdminScopeType.COUNTRY, countryId } },
            },
            select: { id: true },
          })

          for (const profile of staleProfiles) {
            if (recipients.length > 0) {
              await Promise.all(recipients.map((r) => createAdminNotification({
                adminUserId: r.id,
                type       : "PROFILE_STALE_FLAGGED",
                title      : "Profile flag unreviewed",
                message    : `${profile.merchantAccount.legalBusinessName}'s public profile has been flagged for over ${PROFILE_STALE_NOTIFY_HOURS} hours.`,
                metadata   : { merchantId: profile.merchantAccountId },
              })))
              profilesNotified += recipients.length
            }
            await prisma.merchantProfile.update({ where: { id: profile.id }, data: { staleNotifiedAt: new Date() } })
          }
        }
      }

      if (profilesNotified) {
        cronLog.info({ profilesNotified }, "Merchant-ops notifications reconciled")
      }
    } catch (err) {
      cronLog.error({ err }, "merchant-ops-notifications-cron failed")
    }
  }))

  cronLog.info({ expression: cronExpression, intervalHours: DOCUMENT_EXPIRY_CRON_INTERVAL_HOURS }, "Merchant-ops notifications cron scheduled")

  return task
}
