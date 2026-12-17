import { prisma } from "@repo/db"
import { AdminPermissions, AdminScopeType, AdminUserStatus } from "@repo/types/enums"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { sendEmail } from "@/lib/email/mailer"
import { createAdminNotification } from "./admin.notification.service"
import {
  type ZoneChangeDescriptor,
  zoneChangeMerchantSummary,
  zoneChangeAdminSummary,
  buildZoneMerchantEmail,
  buildZoneAdminEmail,
} from "@/lib/email/templates/zone-notice"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"

export type { ZoneChangeDescriptor }

const log = logger.child({ module: "zone-notification-service" })

/*
 * Fan-out for "an operational zone changed":
 *   • every merchant with a live outlet in the zone  → MerchantNotification row
 *                                                    + best-effort email
 *   • every admin holding SETTINGS_ZONES_RECEIVE_ALERT scoped to the zone's
 *     city or country (globals excluded)           → AdminNotification row
 *                                                    + best-effort email
 *
 * Customers are intentionally NOT notified here — that needs a
 * ConsumerNotification model and a reliable address→zone resolution that
 * don't exist yet (ConsumerAddress.city is free text, coords are nullable,
 * and there's no order/subscription signal for "which customers care").
 * See the stage-3 notes.
 *
 * Fully best-effort: this never throws. Callers fire it and forget (`void`),
 * so a slow SMTP batch never holds up the admin's request — the zone mutation
 * and its own audit log are the durable record. For deactivate, pass
 * `snapshot` (captured before the outlet-zone recompute moves outlets off the
 * zone); everyone else lets it self-resolve the affected outlets.
 */
export interface ZoneNotificationSnapshot {
  merchantIds  : string[]
  outletCount: number
}

export async function notifyZoneChange(
  zoneId  : string,
  change  : ZoneChangeDescriptor,
  actorId : string,
  snapshot?: ZoneNotificationSnapshot,
): Promise<void> {
  try {
    const zone = await prisma.zone.findUnique({
      where : { id: zoneId },
      select: { id: true, name: true, cityId: true },
    })
    if (!zone) return

    const city = await prisma.city.findUnique({
      where : { id: zone.cityId },
      select: { id: true, name: true, slug: true, countryId: true },
    })
    if (!city) return

    let merchantIds: string[]
    let outletCount: number
    if (snapshot) {
      merchantIds = snapshot.merchantIds
      outletCount = snapshot.outletCount
    } else {
      const outlets = await prisma.outlet.findMany({
        where : { zoneId: zone.id, deletedAt: null },
        select: { merchantId: true },
      })
      merchantIds = [...new Set(outlets.map((o) => o.merchantId))]
      outletCount = outlets.length
    }

    const merchants = merchantIds.length
      ? await prisma.merchantAccount.findMany({
          where : { id: { in: merchantIds }, deletedAt: null },
          select: { id: true, businessEmail: true },
        })
      : []

    const ctx = { cityName: city.name, zoneName: zone.name }
    const notifType = change.kind === "LEVEL" ? "ZONE_CAPABILITY_CHANGED" : "ZONE_STATUS_CHANGED"
    const metadata = { zoneId: zone.id, cityId: city.id, citySlug: city.slug, changeKind: change.kind }

    // ── Merchants ────────────────────────────────────────────────────────────
    const merchantSummary = zoneChangeMerchantSummary(change, ctx)
    const merchantEmail = buildZoneMerchantEmail(change, ctx)
    const merchantResults = await Promise.allSettled(
      merchants.flatMap((v) => [
        prisma.merchantNotification.create({
          data: {
            merchantId: v.id,
            type    : notifType,
            title   : merchantSummary.headline,
            message : merchantSummary.body,
            metadata,
          },
        }),
        sendEmail({ to: v.businessEmail, ...merchantEmail }),
      ]),
    )

    // ── Admins (scoped to the city or its country, never global) ───────────
    const adminRecipients = await prisma.adminUser.findMany({
      where: {
        status     : AdminUserStatus.active,
        id         : { not: actorId },
        ...effectivelyHoldsWhere(AdminPermissions.SETTINGS_ZONES_RECEIVE_ALERT),
        scopes     : {
          some: {
            OR: [
              { scopeType: AdminScopeType.COUNTRY, countryId: city.countryId },
              { scopeType: AdminScopeType.CITY, cityId: city.id },
            ],
          },
        },
      },
      select: { id: true, email: true },
    })

    const adminCtx = { ...ctx, merchantCount: merchants.length, outletCount }
    const adminSummary = zoneChangeAdminSummary(change, adminCtx)
    const adminEmail = buildZoneAdminEmail(change, adminCtx, city.slug ?? city.id)
    const adminResults = await Promise.allSettled(
      adminRecipients.flatMap((a) => [
        createAdminNotification({
          adminUserId: a.id,
          type       : notifType,
          title      : adminSummary.headline,
          message    : adminSummary.body,
          metadata,
        }),
        sendEmail({ to: a.email, ...adminEmail }),
      ]),
    )

    const merchantFailures = merchantResults.filter((r) => r.status === "rejected").length
    const adminFailures = adminResults.filter((r) => r.status === "rejected").length

    auditService.log({
      adminUserId: actorId,
      action     : "zone.change_notified",
      entityType : "Zone",
      entityId   : zone.id,
      changes    : { after: { changeKind: change.kind } },
      metadata   : {
        cityId        : city.id,
        merchantsNotified: merchants.length,
        outletCount,
        adminsNotified : adminRecipients.length,
        merchantFailures,
        adminFailures,
      },
    })

    if (merchantFailures || adminFailures) {
      log.warn({ zoneId, merchantFailures, adminFailures }, "Some zone-change notifications failed to persist")
    } else {
      log.info(
        { zoneId, merchantsNotified: merchants.length, adminsNotified: adminRecipients.length, changeKind: change.kind },
        "Zone-change notifications sent",
      )
    }
  } catch (err) {
    log.error({ err, zoneId }, "notifyZoneChange failed")
  }
}
