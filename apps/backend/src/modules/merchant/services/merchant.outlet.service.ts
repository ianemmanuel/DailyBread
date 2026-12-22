import { resolveOutletCuisines, flattenCuisineLinks } from "@/lib/menu/cuisines"
import { prisma, Prisma, OutletReviewStatus, OutletAdminStatus } from "@repo/db"
import { ApiError } from "@/middleware/error"
import { logger } from "@/lib/pino/logger"
import { MAX_TEMP_CLOSURE_DAYS } from "@/constants/merchant"
import { resolveOutletGeography } from "./merchant.outletGeography"
import { getOutletCriticalDocuments } from "./merchant.outletDocument.service"
import { validateOperatingHours } from "./merchant.operatingHours"
import { isTemporarilyClosed } from "@/lib/outlet/temporaryClosure"
import type {
  OutletGoLiveStatus, OutletGoLiveBlocker, MerchantOutletGoLiveStatus,
  OutletMealPlanReadiness, OutletMealPlanBlocker,
} from "@repo/types/backend"

/*
 * Outlet registration, editing and the primary-outlet choice are the Go
 * backend's (merchant PLAN 1.8): POST /outlets, PATCH /outlets/:id and
 * POST /outlets/:id/set-primary are routed there, together with the flag
 * checks, Geography's registration eligibility and the initial clearance
 * (which Compliance alone decides). What stays here is the outlet's reads, its
 * availability and operating hours, and the documents.
 */
const serviceLog = logger.child({ module: "merchant-outlet-service" })

//* Ownership guard

async function assertMerchantOwnsOutlet(outletId: string, merchantId: string) {
  const outlet = await prisma.outlet.findUnique({ where: { id: outletId } })
  // Someone else's outlet is indistinguishable from none (principle 6): one
  // condition, one response, so the id space cannot be probed.
  if (!outlet || outlet.deletedAt || outlet.merchantId !== merchantId) {
    throw new ApiError(404, "Outlet not found", "NOT_FOUND")
  }
  return outlet
}

//* Get single outlet

export async function getOutlet(merchantId: string, outletId: string) {
  const outlet = await prisma.outlet.findUnique({
    where  : { id: outletId },
    include: {
      operatingHours: { orderBy: { dayOfWeek: "asc" } },
      /*
       * Cuisines are DERIVED from the merchant's profile plus the dishes this
       * outlet actually sells. The old `cuisines` include read OutletCuisine,
       * which nothing ever wrote — so this panel has always rendered an empty
       * list. See lib/menu/cuisines.ts.
       */
      merchant: {
        select: {
          merchantProfile: {
            select: { cuisines: { select: { cuisine: { select: { id: true, name: true, slug: true } } } } },
          },
        },
      },
      meals: {
        where : { deletedAt: null },
        select: {
          menuItem: {
            select: { cuisines: { select: { cuisine: { select: { id: true, name: true, slug: true } } } } },
          },
        },
      },
    },
  })

  // Another merchant's outlet answers exactly like a missing one (principle 6).
  if (!outlet || outlet.deletedAt || outlet.merchantId !== merchantId) {
    throw new ApiError(404, "Outlet not found", "NOT_FOUND")
  }

  const [city, goLiveStatus, mealPlanReadiness] = await Promise.all([
    prisma.city.findUnique({
      where : { id: outlet.cityId },
      select: { id: true, name: true },
    }),
    getOutletGoLiveStatus(outletId),
    getOutletMealPlanReadiness(outletId),
  ])

  // The two raw relations exist only to feed the derivation; they are stripped
  // so the response keeps the flat `cuisines` shape the page already renders.
  const { merchant, meals, ...rest } = outlet
  const cuisines = resolveOutletCuisines({
    profileCuisines: flattenCuisineLinks(merchant?.merchantProfile?.cuisines),
    dishCuisines   : meals.flatMap((meal) => flattenCuisineLinks(meal.menuItem.cuisines)),
  })

  // The go-live status carries Geography's answer by public name only, so
  // the merchant and the ERP read the same object.
  const merchantGoLiveStatus: MerchantOutletGoLiveStatus = goLiveStatus

  return {
    ...rest,
    isTemporarilyClosed: isTemporarilyClosed(outlet.temporarilyClosedUntil, new Date()),
    cuisines, city, goLiveStatus: merchantGoLiveStatus, mealPlanReadiness,
  }
}

//* Meal-plan eligibility — the single chokepoint a future meal-plan-creation
//* flow calls. An outlet may offer meal plans only when it's cleared for
//* on-demand serving, Geography permits meal plans at its point (Go's
//* mealPlans capability, slice 9), AND (per
//* Country.outletInspectionPolicy) has a current passing — or explicitly
//* waived — physical premises inspection. Deliberately NOT a gate on
//* on-demand serving itself, matching Uber Eats / DoorDash. Computed live,
//* never stored (OutletMealPlanReadiness).

export async function getOutletMealPlanReadiness(outletId: string): Promise<OutletMealPlanReadiness> {
  const outlet = await prisma.outlet.findUnique({
    where : { id: outletId },
    select: {
      id: true, deletedAt: true, merchantDisabledAt: true, latitude: true, longitude: true,
      clearanceStatus: true, adminStatus: true, status: true, reviewStatus: true, temporarilyClosedUntil: true,
      merchant: { select: { country: { select: { outletInspectionPolicy: true } } } },
    },
  })
  if (!outlet || outlet.deletedAt) throw new ApiError(404, "Outlet not found", "NOT_FOUND")

  const [geo, latestInspection] = await Promise.all([
    resolveOutletGeography({ latitude: outlet.latitude, longitude: outlet.longitude }),
    prisma.outletInspection.findFirst({
      where  : { outletId, status: { not: "CANCELLED" } },
      orderBy: { createdAt: "desc" },
      select : { status: true, validUntil: true },
    }),
  ])

  const policy = outlet.merchant.country.outletInspectionPolicy
  const inspectionRequired = policy !== "NONE"
  const geographyAllowsMealPlans = geo.geography.capabilities.mealPlans
  const now = new Date()
  const blockers: OutletMealPlanBlocker[] = []

  // The outlet must first be cleared for on-demand serving at all — same set
  // of gates getOutletGoLiveStatus applies for isClearedToServe, kept in
  // lockstep so a merchant-deactivated outlet can't look meal-plan-eligible.
  const clearedToServe =
    outlet.clearanceStatus === "CLEARED" &&
    outlet.status === "ACTIVE" &&
    outlet.adminStatus === OutletAdminStatus.ACTIVE &&
    outlet.reviewStatus !== OutletReviewStatus.MANUALLY_REJECTED &&
    !isTemporarilyClosed(outlet.temporarilyClosedUntil, new Date()) &&
    !outlet.merchantDisabledAt
  if (!clearedToServe) blockers.push("NOT_CLEARED_TO_SERVE")

  blockers.push(...geo.mealPlans)

  if (inspectionRequired) {
    const s = latestInspection?.status ?? null
    if (s === null) blockers.push("INSPECTION_REQUIRED")
    else if (s === "SCHEDULED") blockers.push("INSPECTION_SCHEDULED")
    else if (s === "IN_PROGRESS") blockers.push("INSPECTION_IN_PROGRESS")
    else if (s === "FAILED") blockers.push("INSPECTION_FAILED")
    else if (s === "PASSED" && latestInspection?.validUntil && latestInspection.validUntil < now) {
      blockers.push("INSPECTION_EXPIRED")
    }
    // PASSED (unexpired) or WAIVED → no blocker.
  }

  return {
    outletId,
    eligible            : blockers.length === 0,
    policy,
    geographyAllowsMealPlans,
    inspectionRequired,
    inspectionStatus    : latestInspection?.status ?? null,
    inspectionValidUntil: latestInspection?.validUntil?.toISOString() ?? null,
    blockers,
  }
}

//* Go-live status — the outlet-level counterpart to getMerchantGoLiveStatus.
//* Combines the outlet's own gates (clearance, admin status, content review,
//* merchant deactivation, temporary closure) with what Geography permits at
//* its point (Go's ordering capability and reasons, slice 9) and, for the
//* customer-facing answer, whether the merchant's storefront is published.
//* Computed live, never stored (OutletGoLiveStatus). Backend is the source of
//* truth — the dashboards render off this, they never re-derive it.

export async function getOutletGoLiveStatus(outletId: string): Promise<OutletGoLiveStatus> {
  const outlet = await prisma.outlet.findUnique({
    where : { id: outletId },
    select: {
      id: true, merchantId: true, deletedAt: true, merchantDisabledAt: true, latitude: true, longitude: true,
      clearanceStatus: true, adminStatus: true, status: true, reviewStatus: true, temporarilyClosedUntil: true,
    },
  })
  if (!outlet || outlet.deletedAt) throw new ApiError(404, "Outlet not found", "NOT_FOUND")

  const [profile, geo, criticalDocuments] = await Promise.all([
    prisma.merchantProfile.findUnique({
      where : { merchantAccountId: outlet.merchantId },
      select: { isPublished: true },
    }),
    resolveOutletGeography({ latitude: outlet.latitude, longitude: outlet.longitude }),
    getOutletCriticalDocuments(outletId),
  ])

  const merchantPublished = profile?.isPublished ?? false
  const blockers: OutletGoLiveBlocker[] = []

  if (outlet.clearanceStatus === "PENDING_DOCUMENTS")                blockers.push("PENDING_DOCUMENTS")
  if (outlet.reviewStatus === OutletReviewStatus.MANUALLY_REJECTED)  blockers.push("REVIEW_REJECTED")
  if (outlet.status === "PENDING_ACTIVATION")                        blockers.push("OUTLET_PENDING_ACTIVATION")
  if (outlet.status === "SUSPENDED")                                 blockers.push("OUTLET_SUSPENDED")
  if (outlet.adminStatus === "SUSPENDED_COMPLIANCE")                 blockers.push("OUTLET_SUSPENDED_COMPLIANCE")
  if (outlet.status === "DECOMMISSIONED")                            blockers.push("OUTLET_BANNED")
  if (outlet.merchantDisabledAt)                                       blockers.push("OUTLET_DEACTIVATED")
  if (isTemporarilyClosed(outlet.temporarilyClosedUntil, new Date())) blockers.push("TEMPORARILY_CLOSED")

  blockers.push(...geo.ordering)

  const isClearedToServe = blockers.length === 0
  if (!merchantPublished) blockers.push("MERCHANT_NOT_LIVE")

  return {
    outletId         : outlet.id,
    clearanceStatus  : outlet.clearanceStatus,
    isClearedToServe,
    isAcceptingOrders: isClearedToServe && merchantPublished,
    merchantPublished,
    blockers,
    criticalDocuments,
    geography: geo.geography,
  }
}

//* Inspection history for one of the merchant's own outlets — read-only. The
//* merchant never schedules or acts on an inspection, they just see where it
//* stands (mirrors how a merchant sees, but can't act on, a compliance case).

export async function listOutletInspectionsForMerchant(merchantId: string, outletId: string) {
  await assertMerchantOwnsOutlet(outletId, merchantId)
  const rows = await prisma.outletInspection.findMany({
    where  : { outletId },
    orderBy: { createdAt: "desc" },
  })
  return rows.map((r) => ({
    id              : r.id,
    outletId        : r.outletId,
    status          : r.status,
    scheduledFor    : r.scheduledFor?.toISOString() ?? null,
    inspectorAdminId: r.inspectorAdminId,
    startedAt       : r.startedAt?.toISOString() ?? null,
    completedAt     : r.completedAt?.toISOString() ?? null,
    validUntil      : r.validUntil?.toISOString() ?? null,
    findings        : r.findings,
    failureReasons  : r.failureReasons,
    waiveReason     : r.waiveReason,
    notes           : r.notes,
    photoCount      : r.photos.length,
    createdAt       : r.createdAt.toISOString(),
  }))
}

//* List outlets

export interface ListOutletsParams {
  /** Free text over outlet name and address. */
  search?: string
  /** ACTIVE | SUSPENDED | SUSPENDED_COMPLIANCE | BANNED (= DECOMMISSIONED) | PENDING_ACTIVATION. */
  status?: string
  /** A RESTRICTED member's outlets (merchant PLAN 1.3); null/undefined = all. */
  outletIds?: string[] | null
  cityId?: string
  page?  : number
  pageSize?: number
}

/*
 * The list's status filter keeps its values; the lifecycle is Outlet.status
 * (the Go backend's) and adminStatus only the compliance marker.
 */
function merchantLifecycleWhere(v: string): Prisma.OutletWhereInput {
  switch (v) {
    case "ACTIVE"              : return { status: "ACTIVE", adminStatus: OutletAdminStatus.ACTIVE }
    case "SUSPENDED"           : return { status: "SUSPENDED" }
    case "SUSPENDED_COMPLIANCE": return { adminStatus: "SUSPENDED_COMPLIANCE" }
    case "BANNED"              :
    case "DECOMMISSIONED"      : return { status: "DECOMMISSIONED" }
    case "PENDING_ACTIVATION"  : return { status: "PENDING_ACTIVATION" }
    default                    : return { id: { in: [] } }
  }
}

/**
 * A merchant's own outlets, paginated and filterable server-side.
 *
 * Previously returned every outlet in one unbounded array. That was fine
 * while a merchant had two or three, but the list page is the landing surface
 * for outlet management and has to hold up for a merchant running dozens —
 * filtering and slicing belong in the query, not in the page component.
 */
export async function listOutlets(merchantId: string, params: ListOutletsParams = {}) {
  const now      = new Date()
  const page     = Math.max(1, params.page ?? 1)
  const pageSize = Math.min(50, Math.max(1, params.pageSize ?? 12))

  const where: Prisma.OutletWhereInput = { merchantId, deletedAt: null }
  if (params.cityId) where.cityId = params.cityId
  if (params.outletIds) where.id = { in: params.outletIds }
  if (params.status) Object.assign(where, merchantLifecycleWhere(params.status))
  if (params.search?.trim()) {
    const q = params.search.trim()
    where.OR = [
      { name: { contains: q, mode: "insensitive" } },
      { addressLine1: { contains: q, mode: "insensitive" } },
    ]
  }

  const [outlets, total] = await Promise.all([
    prisma.outlet.findMany({
      where,
      orderBy: [{ isMainOutlet: "desc" }, { createdAt: "asc" }],
      skip   : (page - 1) * pageSize,
      take   : pageSize,
      // No cuisines here: nothing on the list page renders them, and deriving
      // them per row would mean a menu read for every outlet on the page.
      include: { _count: { select: { meals: true } } },
    }),
    prisma.outlet.count({ where }),
  ])

  // City names come from a second batched query. (Outlet.city has been a
  // relation since geography slice 9; this read predates it.)
  const cityIds = [...new Set(outlets.map((o) => o.cityId))]
  const cities  = cityIds.length
    ? await prisma.city.findMany({ where: { id: { in: cityIds } }, select: { id: true, name: true } })
    : []
  const cityMap = new Map(cities.map((c) => [c.id, c]))

  return {
    outlets: outlets.map((o) => ({ ...o, isTemporarilyClosed: isTemporarilyClosed(o.temporarilyClosedUntil, now), city: cityMap.get(o.cityId) ?? null })),
    total,
    page,
    pageSize,
  }
}

/** The merchant's cities, for the list page's city filter. */
export async function listOutletCities(merchantId: string, outletIds?: string[] | null) {
  const rows = await prisma.outlet.findMany({
    where : { merchantId, deletedAt: null, ...(outletIds ? { id: { in: outletIds } } : {}) },
    select: { cityId: true },
    distinct: ["cityId"],
  })
  if (rows.length === 0) return []
  return prisma.city.findMany({
    where  : { id: { in: rows.map((r) => r.cityId) } },
    select : { id: true, name: true },
    orderBy: { name: "asc" },
  })
}

//* Deactivate outlet

export async function deactivateOutlet(merchantId: string, outletId: string) {
  const existing = await assertMerchantOwnsOutlet(outletId, merchantId)

  if (existing.status === "DECOMMISSIONED") {
    throw new ApiError(403, "This outlet has been decommissioned", "OUTLET_DECOMMISSIONED")
  }
  if (existing.merchantDisabledAt) {
    throw new ApiError(400, "This outlet is already deactivated", "ALREADY_DEACTIVATED")
  }

  await prisma.outlet.update({
    where: { id: outletId },
    data : {
      merchantDisabledAt    : new Date(),
      temporarilyClosedUntil: null,
    },
  })

  serviceLog.info({ outletId, merchantId }, "Outlet deactivated by merchant")
  return { success: true }
}

//* Reactivate outlet

export async function reactivateOutlet(merchantId: string, outletId: string) {
  const existing = await assertMerchantOwnsOutlet(outletId, merchantId)

  if (!existing.merchantDisabledAt) {
    throw new ApiError(400, "This outlet is not deactivated", "NOT_DEACTIVATED")
  }
  if (existing.status === "SUSPENDED" || existing.status === "DECOMMISSIONED" || existing.adminStatus !== OutletAdminStatus.ACTIVE) {
    throw new ApiError(403, "This outlet cannot be reactivated — contact support", "OUTLET_NOT_ACTIVE")
  }

  await prisma.outlet.update({
    where: { id: outletId },
    data : { merchantDisabledAt: null },
  })

  serviceLog.info({ outletId, merchantId }, "Outlet reactivated by merchant")
  return { success: true }
}

//* Temporarily close outlet

export async function closeOutletTemporarily(merchantId: string, outletId: string, reopenAt: Date) {
  const existing = await assertMerchantOwnsOutlet(outletId, merchantId)

  if (existing.status !== "ACTIVE" || existing.adminStatus !== OutletAdminStatus.ACTIVE) {
    throw new ApiError(403, "This outlet is not active", "OUTLET_NOT_ACTIVE")
  }
  if (existing.merchantDisabledAt) {
    throw new ApiError(400, "Outlet is deactivated. Reactivate it first.", "OUTLET_DEACTIVATED")
  }

  const now     = new Date()
  const maxDate = new Date(now.getTime() + MAX_TEMP_CLOSURE_DAYS * 24 * 60 * 60 * 1000)

  if (reopenAt <= now)    throw new ApiError(400, "Reopen date must be in the future", "INVALID_REOPEN_DATE")
  if (reopenAt > maxDate) throw new ApiError(400, `Temporary closure cannot exceed ${MAX_TEMP_CLOSURE_DAYS} days. Deactivate for longer closures.`, "CLOSURE_TOO_LONG")

  await prisma.outlet.update({
    where: { id: outletId },
    data : { temporarilyClosedUntil: reopenAt },
  })

  serviceLog.info({ outletId, merchantId, reopenAt }, "Outlet temporarily closed")
  return { success: true, reopenAt }
}

//* Reopen outlet early

export async function reopenOutlet(merchantId: string, outletId: string) {
  const existing = await assertMerchantOwnsOutlet(outletId, merchantId)

  if (!isTemporarilyClosed(existing.temporarilyClosedUntil, new Date())) {
    throw new ApiError(400, "This outlet is not temporarily closed", "NOT_TEMPORARILY_CLOSED")
  }

  await prisma.outlet.update({
    where: { id: outletId },
    data : { temporarilyClosedUntil: null },
  })

  serviceLog.info({ outletId, merchantId }, "Outlet reopened early by merchant")
  return { success: true }
}

//* Set operating hours

export async function setOperatingHours(merchantId: string, outletId: string, hours: unknown) {
  await assertMerchantOwnsOutlet(outletId, merchantId)

  const parsed = validateOperatingHours(hours)
  if (!parsed.ok) {
    throw new ApiError(400, parsed.message, "INVALID_OPERATING_HOURS")
  }

  /*
   * Replace the outlet's current (open-ended) week rather than upserting day by
   * day. The previous version did:
   *
   *   upsert({ where: { outletId_dayOfWeek_validFrom: { …, validFrom: null! } } })
   *
   * which never worked — Prisma rejects `null` inside a compound-unique input
   * (the `null!` was the assertion silencing that), so every save threw a
   * PrismaClientValidationError that surfaced to the merchant as the mapper's
   * generic "Invalid data provided."
   *
   * The constraint could not have saved us anyway: `@@unique([outletId,
   * dayOfWeek, validFrom])` does not deduplicate rows where `validFrom` is
   * NULL, because Postgres treats NULLs as distinct in a unique index. So a
   * working per-day upsert would still have been able to accumulate duplicate
   * Mondays. Deleting the open-ended rows and re-inserting them in one
   * transaction is both correct and self-healing for any duplicates already
   * stored.
   *
   * Scoped to `validFrom: null` on purpose: dated, time-bounded schedules are
   * what that column is for, and this endpoint only manages the standing week.
   */
  await prisma.$transaction([
    prisma.outletOperatingHours.deleteMany({ where: { outletId, validFrom: null } }),
    prisma.outletOperatingHours.createMany({
      data: parsed.hours.map((entry) => ({ outletId, ...entry, validFrom: null })),
    }),
  ])

  serviceLog.info({ outletId, merchantId, days: parsed.hours.length }, "Operating hours updated")
  return { success: true }
}