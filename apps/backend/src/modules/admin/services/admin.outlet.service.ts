import { prisma, OutletAdminStatus, OutletReviewStatus } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { getCountryIdFromSlug } from "../helpers/get-country-id.helper"
import { getOutletGoLiveStatus, getOutletMealPlanReadiness } from "@/modules/merchant"
import { toCsv } from "@/lib/csv"
import { isTemporarilyClosed } from "@/lib/outlet/temporaryClosure"
import { openSuspensions, SUSPENDED_BY_COMPLIANCE, withSuspension } from "@/lib/outlet/suspension"


/*
 * Admin-side outlet moderation — the gap documented throughout CLAUDE.md's
 * "Merchant management" section (no admin.outlet.* surface existed at all
 * before this). Two independent axes, same as the schema already implied:
 *   - reviewStatus: resolves a merchant-side profanity/duplicate/proximity
 *     flag (approve clears it, reject requires a reason and is purely a
 *     content-moderation verdict — it does NOT itself suspend the outlet).
 *   - status: the operational lifecycle, served by the Go backend (merchant
 *     PLAN 1.8). Why an outlet is suspended is in its suspension records.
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
 * Outlet.status (the Go backend's, merchant PLAN 1.8). BANNED reads as
 * DECOMMISSIONED.
 */
function lifecycleWhere(v: string) {
  switch (v) {
    case "ACTIVE"              : return { status: "ACTIVE" as const }
    case "SUSPENDED"           : return { status: "SUSPENDED" as const }
    case "SUSPENDED_COMPLIANCE": return SUSPENDED_BY_COMPLIANCE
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
      include: { merchant: { select: { id: true, legalBusinessName: true, countryId: true } }, suspensions: openSuspensions(new Date()) },
      orderBy: [{ flaggedAt: "desc" }, { createdAt: "desc" }],
    }),
    prisma.outlet.count({ where }),
    prisma.outlet.count({ where: { deletedAt: null, reviewStatus: OutletReviewStatus.FLAGGED, merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, status: "SUSPENDED", merchant: { ...merchantCountryFilter, deletedAt: null } } }),
    prisma.outlet.count({ where: { deletedAt: null, ...SUSPENDED_BY_COMPLIANCE, merchant: { ...merchantCountryFilter, deletedAt: null } } }),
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
      ...withSuspension(o),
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
    adminStatus       : o.status,
    flagReasons       : o.flagReasons.join("; "),
    rejectionReason   : o.rejectionReason ?? "",
    adminSuspensionReason: o.adminSuspensionReason ?? "",
    adminBanReason    : o.adminBanReason ?? "",
    createdAt         : o.createdAt.toISOString().slice(0, 10),
  })), [
    { key: "name",                   label: "Outlet" },
    { key: "merchant",                 label: "Merchant" },
    { key: "reviewStatus",           label: "Review Status" },
    { key: "adminStatus",            label: "Status" },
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
    include: { merchant: { select: { id: true, legalBusinessName: true, countryId: true } }, suspensions: openSuspensions(new Date()) },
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
    ...withSuspension(outlet),
    isTemporarilyClosed: isTemporarilyClosed(outlet.temporarilyClosedUntil, new Date()),
    city, goLiveStatus, mealPlanReadiness,
  }
}

//* The review decision (approve / reject) is the Go backend's too (merchant PLAN
//* 1.8): it is the single writer of Outlet.reviewStatus.
//*
//* Operational status — suspend/reinstate/decommission/activate — is the Go
//* backend's (merchant PLAN 1.8): /admin/v1/merchants/outlets/:id/{suspend,
//* reinstate,ban,decommission,unban,activate} are routed to it by the gateway.
