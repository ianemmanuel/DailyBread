import { prisma, OutletAdminStatus, OutletReviewStatus } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { getCountryIdFromSlug } from "../helpers/get-country-id.helper"
import { getOutletGoLiveStatus, getOutletMealPlanReadiness } from "@/modules/merchant"
import { toCsv } from "@/lib/csv"
import { isTemporarilyClosed } from "@/lib/outlet/temporaryClosure"

const serviceLog = logger.child({ module: "admin-outlet-service" })

/*
 * Admin-side outlet moderation — the gap documented throughout CLAUDE.md's
 * "Merchant management" section (no admin.outlet.* surface existed at all
 * before this). Two independent axes, same as the schema already implied:
 *   - reviewStatus: resolves a merchant-side profanity/duplicate/proximity
 *     flag (approve clears it, reject requires a reason and is purely a
 *     content-moderation verdict — it does NOT itself suspend the outlet).
 *   - status: the operational lifecycle, served by the Go backend (merchant
 *     PLAN 1.8); adminStatus is only the interim compliance marker.
 */

function assertCountryInScope(countryId: string, scope: AdminScopeContext): void {
  if (!scope.isGlobal && !scope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This outlet is outside your scope", "SCOPE_FORBIDDEN")
  }
}

interface OutletFilters {
  reviewStatus?: OutletReviewStatus
  adminStatus? : OutletAdminStatus
  countrySlug? : string
  search?      : string
  /** Filter to one merchant's outlets — used by the "View in Outlet Moderation" link off the merchant account detail page's own outlet table. */
  merchantId?    : string
}

/*
 * The ERP's status filter keeps its legacy values; the lifecycle is
 * Outlet.status (the Go backend's, merchant PLAN 1.8) and adminStatus is only
 * the interim compliance marker. BANNED reads as DECOMMISSIONED.
 */
function lifecycleWhere(v: string) {
  switch (v) {
    case "ACTIVE"              : return { status: "ACTIVE" as const, adminStatus: OutletAdminStatus.ACTIVE }
    case "SUSPENDED"           : return { status: "SUSPENDED" as const }
    case "SUSPENDED_COMPLIANCE": return { adminStatus: "SUSPENDED_COMPLIANCE" as const }
    case "BANNED"              :
    case "DECOMMISSIONED"      : return { status: "DECOMMISSIONED" as const }
    case "PENDING_ACTIVATION"  : return { status: "PENDING_ACTIVATION" as const }
    default                    : return { id: "__none__" }
  }
}

//* Shared where-builder — used by both listOutlets and exportOutletsCsv.
async function buildOutletsWhere(params: OutletFilters, scope: AdminScopeContext) {
  const { reviewStatus, adminStatus, search, merchantId } = params
  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const merchantCountryFilter = scope.isGlobal
    ? (countryId ? { countryId } : {})
    : { countryId: { in: scope.countryIds } }

  return {
    deletedAt: null,
    ...(reviewStatus ? { reviewStatus } : {}),
    ...(adminStatus ? lifecycleWhere(adminStatus) : {}),
    ...(merchantId ? { merchantId } : {}),
    merchant: { ...merchantCountryFilter, deletedAt: null },
    ...(search
      ? {
          OR: [
            { name: { contains: search, mode: "insensitive" as const } },
            { merchant: { legalBusinessName: { contains: search, mode: "insensitive" as const } } },
          ],
        }
      : {}),
  }
}

export async function listOutlets(
  scope : AdminScopeContext,
  params: OutletFilters & { page?: number; pageSize?: number } = {},
) {
  const { page = 1, pageSize = 20 } = params
  const skip = (page - 1) * pageSize

  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const merchantCountryFilter = scope.isGlobal
    ? (countryId ? { countryId } : {})
    : { countryId: { in: scope.countryIds } }

  const where = await buildOutletsWhere(params, scope)

  const [outlets, total, flaggedCount, suspendedCount, complianceSuspendedCount, bannedCount, pendingDocsCount] = await Promise.all([
    prisma.outlet.findMany({
      where,
      skip,
      take   : pageSize,
      include: { merchant: { select: { id: true, legalBusinessName: true, countryId: true } } },
      orderBy: [{ flaggedAt: "desc" }, { createdAt: "desc" }],
    }),
    prisma.outlet.count({ where }),
    prisma.outlet.count({ where: { deletedAt: null, reviewStatus: OutletReviewStatus.FLAGGED, merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, status: "SUSPENDED", merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, adminStatus: "SUSPENDED_COMPLIANCE", merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, status: "DECOMMISSIONED", merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, clearanceStatus: "PENDING_DOCUMENTS", merchant: { ...merchantCountryFilter, deletedAt: null } } }),
  ])

  const cityIds = [...new Set(outlets.map((o) => o.cityId))]
  const cities  = cityIds.length
    ? await prisma.city.findMany({ where: { id: { in: cityIds } }, select: { id: true, name: true } })
    : []
  const cityById = new Map(cities.map((c) => [c.id, c]))

  return {
    outlets: outlets.map((o) => ({
      ...o,
      isTemporarilyClosed: isTemporarilyClosed(o.temporarilyClosedUntil, new Date()),
      merchant: o.merchant,
      city: cityById.get(o.cityId) ?? null,
    })),
    counts : {
      flagged            : flaggedCount,
      suspended          : suspendedCount,
      complianceSuspended: complianceSuspendedCount,
      banned             : bannedCount,
      pendingDocs        : pendingDocsCount,
    },
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  }
}

const MAX_OUTLETS_EXPORT_ROWS = 5000

export async function exportOutletsCsv(scope: AdminScopeContext, params: OutletFilters = {}): Promise<string> {
  const where = await buildOutletsWhere(params, scope)
  const rows = await prisma.outlet.findMany({
    where,
    take   : MAX_OUTLETS_EXPORT_ROWS,
    orderBy: [{ flaggedAt: "desc" }, { createdAt: "desc" }],
    include: { merchant: { select: { legalBusinessName: true } } },
  })
  return toCsv(rows.map((o) => ({
    name              : o.name,
    merchant            : o.merchant.legalBusinessName,
    reviewStatus      : o.reviewStatus,
    adminStatus       : o.adminStatus,
    flagReasons       : o.flagReasons.join("; "),
    rejectionReason   : o.rejectionReason ?? "",
    adminSuspensionReason: o.adminSuspensionReason ?? "",
    adminBanReason    : o.adminBanReason ?? "",
    createdAt         : o.createdAt.toISOString().slice(0, 10),
  })), [
    { key: "name",                   label: "Outlet" },
    { key: "merchant",                 label: "Merchant" },
    { key: "reviewStatus",           label: "Review Status" },
    { key: "adminStatus",            label: "Admin Status" },
    { key: "flagReasons",            label: "Flag Reasons" },
    { key: "rejectionReason",        label: "Rejection Reason" },
    { key: "adminSuspensionReason",  label: "Suspension Reason" },
    { key: "adminBanReason",         label: "Ban Reason" },
    { key: "createdAt",              label: "Created" },
  ])
}

async function getOutletWithScope(outletId: string, scope: AdminScopeContext) {
  const outlet = await prisma.outlet.findUnique({
    where  : { id: outletId },
    include: { merchant: { select: { id: true, legalBusinessName: true, countryId: true } } },
  })
  if (!outlet || outlet.deletedAt) throw new ApiError(404, "Outlet not found", "NOT_FOUND")
  assertCountryInScope(outlet.merchant.countryId, scope)
  return outlet
}

export async function getOutletForAdmin(outletId: string, scope: AdminScopeContext) {
  const outlet = await getOutletWithScope(outletId, scope)
  /*
   * Where the outlet sits is Geography's answer, inside goLiveStatus.geography
   * (area and zone by public name, capabilities at the point; "unavailable"
   * when the Go backend cannot be asked, never a failed page). The map and the
   * full location check are the ERP's own call to the admin geography check
   * (GET /api/admin/v1/geography/check, settings:geography:read; slice 9 D2).
   */
  const [city, goLiveStatus, mealPlanReadiness] = await Promise.all([
    prisma.city.findUnique({ where: { id: outlet.cityId }, select: { id: true, name: true } }),
    getOutletGoLiveStatus(outletId),
    getOutletMealPlanReadiness(outletId),
  ])
  return {
    ...outlet,
    isTemporarilyClosed: isTemporarilyClosed(outlet.temporarilyClosedUntil, new Date()),
    city, goLiveStatus, mealPlanReadiness,
  }
}

//* Review — resolves a merchant-side flag. Approve doesn't undo the flag
//* history (flagReasons stays as an audit trail); reject requires a
//* reason and is a pure content-moderation verdict — it deliberately does
//* NOT touch adminStatus, same "the flag is visible, the operational
//* action is separate" pattern as compliance issues never auto-suspending.

export async function approveOutlet(outletId: string, actorId: string, scope: AdminScopeContext) {
  const outlet = await getOutletWithScope(outletId, scope)
  if (outlet.reviewStatus === OutletReviewStatus.MANUALLY_APPROVED) {
    throw new ApiError(400, "This outlet is already approved", "ALREADY_APPROVED")
  }

  const updated = await prisma.outlet.update({
    where: { id: outletId },
    data : {
      reviewStatus   : OutletReviewStatus.MANUALLY_APPROVED,
      reviewedAt      : new Date(),
      adminReviewedBy: actorId,
      rejectionReason: null,
    },
  })

  serviceLog.info({ outletId, actorId }, "Outlet approved")
  auditService.log({
    adminUserId: actorId,
    action     : "outlet.approved",
    entityType : "Outlet",
    entityId   : outletId,
    changes    : { before: { reviewStatus: outlet.reviewStatus }, after: { reviewStatus: "MANUALLY_APPROVED" } },
  })

  return updated
}

export async function rejectOutlet(outletId: string, reason: string, actorId: string, scope: AdminScopeContext) {
  if (!reason?.trim()) throw new ApiError(400, "A reason is required to reject an outlet", "REASON_REQUIRED")

  const outlet = await getOutletWithScope(outletId, scope)
  if (outlet.reviewStatus === OutletReviewStatus.MANUALLY_REJECTED) {
    throw new ApiError(400, "This outlet is already rejected", "ALREADY_REJECTED")
  }

  const updated = await prisma.outlet.update({
    where: { id: outletId },
    data : {
      reviewStatus   : OutletReviewStatus.MANUALLY_REJECTED,
      reviewedAt      : new Date(),
      adminReviewedBy: actorId,
      rejectionReason: reason.trim(),
    },
  })

  serviceLog.warn({ outletId, actorId }, "Outlet rejected")
  auditService.log({
    adminUserId: actorId,
    action     : "outlet.rejected",
    entityType : "Outlet",
    entityId   : outletId,
    changes    : { before: { reviewStatus: outlet.reviewStatus }, after: { reviewStatus: "MANUALLY_REJECTED" } },
    metadata   : { reason: reason.trim() },
  })

  return updated
}

//* Operational status — suspend/reinstate/decommission/activate — is the Go
//* backend's (merchant PLAN 1.8): /admin/v1/merchants/outlets/:id/{suspend,
//* reinstate,ban,decommission,unban,activate} are routed to it by the gateway.
