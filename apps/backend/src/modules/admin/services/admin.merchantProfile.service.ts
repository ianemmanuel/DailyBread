import { prisma, ProfileReviewStatus, MerchantNotificationType } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"
import { signProfileMediaUrls } from "@/modules/merchant"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { getCountryIdFromSlug } from "../helpers/get-country-id.helper"
import { toCsv } from "@/lib/csv"

const serviceLog = logger.child({ module: "admin-merchant-profile-service" })

/*
 * Merchant public-profile moderation queue — deliberately simple, same
 * "no claim/escalate machinery" reasoning as MerchantAppeal (see
 * admin.merchant.appeal.service.ts): profile-moderation volume doesn't
 * justify a workflow as heavy as applications/compliance. An admin with
 * MERCHANTS_PROFILES_MODERATE just approves or rejects-with-reason directly.
 */

function assertCountryInScope(countryId: string, scope: AdminScopeContext): void {
  if (!scope.isGlobal && !scope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This merchant is outside your scope", "SCOPE_FORBIDDEN")
  }
}

interface MerchantProfileFilters {
  status?     : ProfileReviewStatus
  countrySlug?: string
  search?     : string
}

//* Shared where-builder — used by both listMerchantProfiles and
//* exportMerchantProfilesCsv.
async function buildMerchantProfilesWhere(params: MerchantProfileFilters, scope: AdminScopeContext) {
  const { status, search } = params
  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const merchantCountryFilter = scope.isGlobal
    ? (countryId ? { countryId } : {})
    : { countryId: { in: scope.countryIds } }

  // Comprehensive search, not a merchant picker — no bounded-list combobox
  // exists for "every merchant" anywhere in this app (unlike country/
  // category/docType, which are small catalogs), so a free-text search
  // across everything an admin might actually type is the right tool
  // here instead of a dropdown that could grow unusably long.
  return {
    ...(status ? { reviewStatus: status } : {}),
    merchantAccount: { ...merchantCountryFilter, deletedAt: null },
    ...(search ? {
      OR: [
        { displayName: { contains: search, mode: "insensitive" as const } },
        { merchantAccount: { legalBusinessName: { contains: search, mode: "insensitive" as const } } },
        { merchantAccount: { businessEmail: { contains: search, mode: "insensitive" as const } } },
        { merchantAccount: { ownerEmail: { contains: search, mode: "insensitive" as const } } },
        { merchantAccount: { ownerFirstName: { contains: search, mode: "insensitive" as const } } },
        { merchantAccount: { ownerLastName: { contains: search, mode: "insensitive" as const } } },
      ],
    } : {}),
  }
}

export async function listMerchantProfiles(
  scope : AdminScopeContext,
  params: MerchantProfileFilters & { page?: number; pageSize?: number } = {},
) {
  const { page = 1, pageSize = 20 } = params
  const skip = (page - 1) * pageSize

  const countryId = params.countrySlug ? await getCountryIdFromSlug(params.countrySlug, scope) : undefined
  const merchantCountryFilter = scope.isGlobal
    ? (countryId ? { countryId } : {})
    : { countryId: { in: scope.countryIds } }

  const where = await buildMerchantProfilesWhere(params, scope)

  const [profiles, total, statusCounts] = await Promise.all([
    prisma.merchantProfile.findMany({
      where,
      skip,
      take   : pageSize,
      include: { merchantAccount: { select: { id: true, legalBusinessName: true, countryId: true } } },
      orderBy: [{ flaggedAt: "desc" }, { updatedAt: "desc" }],
    }),
    prisma.merchantProfile.count({ where }),
    prisma.merchantProfile.groupBy({
      by    : ["reviewStatus"],
      where : { merchantAccount: { ...merchantCountryFilter, deletedAt: null } },
      _count: true,
    }),
  ])

  const counts = {
    flagged         : statusCounts.find((s) => s.reviewStatus === ProfileReviewStatus.FLAGGED)?._count ?? 0,
    autoApproved    : statusCounts.find((s) => s.reviewStatus === ProfileReviewStatus.AUTO_APPROVED)?._count ?? 0,
    manuallyApproved: statusCounts.find((s) => s.reviewStatus === ProfileReviewStatus.MANUALLY_APPROVED)?._count ?? 0,
    manuallyRejected: statusCounts.find((s) => s.reviewStatus === ProfileReviewStatus.MANUALLY_REJECTED)?._count ?? 0,
  }

  return {
    profiles: profiles.map((p) => ({ ...p, merchant: p.merchantAccount })),
    counts,
    total,
    page,
    pageSize,
    totalPages: Math.ceil(total / pageSize),
  }
}

const MAX_MERCHANT_PROFILES_EXPORT_ROWS = 5000

export async function exportMerchantProfilesCsv(scope: AdminScopeContext, params: MerchantProfileFilters = {}): Promise<string> {
  const where = await buildMerchantProfilesWhere(params, scope)
  const rows = await prisma.merchantProfile.findMany({
    where,
    take   : MAX_MERCHANT_PROFILES_EXPORT_ROWS,
    orderBy: [{ flaggedAt: "desc" }, { updatedAt: "desc" }],
    include: { merchantAccount: { select: { legalBusinessName: true } } },
  })
  return toCsv(rows.map((p) => ({
    merchant         : p.merchantAccount.legalBusinessName,
    displayName    : p.displayName,
    reviewStatus   : p.reviewStatus,
    isPublished    : p.isPublished,
    flagReasons    : p.flagReasons.join("; "),
    rejectionReason: p.rejectionReason ?? "",
    updatedAt      : p.updatedAt.toISOString().slice(0, 10),
  })), [
    { key: "merchant",          label: "Merchant" },
    { key: "displayName",     label: "Display Name" },
    { key: "reviewStatus",    label: "Review Status" },
    { key: "isPublished",     label: "Published" },
    { key: "flagReasons",     label: "Flag Reasons" },
    { key: "rejectionReason", label: "Rejection Reason" },
    { key: "updatedAt",       label: "Last Updated" },
  ])
}

async function getProfileWithScope(merchantId: string, scope: AdminScopeContext) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, legalBusinessName: true, countryId: true, deletedAt: true },
  })
  if (!merchant || merchant.deletedAt) throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  assertCountryInScope(merchant.countryId, scope)

  const profile = await prisma.merchantProfile.findUnique({ where: { merchantAccountId: merchantId } })
  if (!profile) throw new ApiError(404, "This merchant has no public profile yet", "NOT_FOUND")

  return { merchant, profile }
}

/*
 * The moderation detail page's one read.
 *
 * Deliberately richer than the list row: the whole point of the page is that a
 * moderator sees every field a customer would, in one place, before deciding.
 * That includes the LOGO AND COVER — /merchants/profiles could only ever moderate
 * flagged text, so an inappropriate image had no surface to be acted on at all.
 * The keys are private, so they leave as short-lived signed URLs, using the
 * merchant module's own signer rather than a second copy that could drift.
 *
 * The reviewer id is resolved to a name here rather than on the page, so the
 * frontend never needs a second round trip to answer "who decided this".
 */
export async function getMerchantProfileForAdmin(merchantId: string, scope: AdminScopeContext) {
  const { merchant, profile } = await getProfileWithScope(merchantId, scope)

  const [media, tags, reviewer] = await Promise.all([
    signProfileMediaUrls(profile),
    prisma.merchantProfile.findUnique({
      where : { id: profile.id },
      select: {
        cuisines   : { select: { cuisine   : { select: { id: true, name: true, status: true } } } },
        dietaryTags: { select: { dietaryTag: { select: { id: true, name: true, status: true } } } },
      },
    }),
    profile.reviewedByAdminId
      ? prisma.adminUser.findUnique({
          where : { id: profile.reviewedByAdminId },
          select: { firstName: true, lastName: true, email: true },
        })
      : Promise.resolve(null),
  ])

  return {
    ...profile,
    ...media,
    cuisines   : (tags?.cuisines    ?? []).map((c) => c.cuisine),
    dietaryTags: (tags?.dietaryTags ?? []).map((d) => d.dietaryTag),
    reviewedBy : reviewer
      ? {
          name : [reviewer.firstName, reviewer.lastName].filter(Boolean).join(" ") || reviewer.email,
          email: reviewer.email,
        }
      : null,
    merchant: { id: merchant.id, legalBusinessName: merchant.legalBusinessName, countryId: merchant.countryId },
  }
}

//* Approve — clears the flag (kept in flagReasons as history, not erased)
//* and marks it publishable. Does not itself publish — the merchant still
//* has to hit "Go Live" themselves.

export async function approveMerchantProfile(merchantId: string, actorId: string, scope: AdminScopeContext) {
  const { profile } = await getProfileWithScope(merchantId, scope)
  if (profile.reviewStatus === ProfileReviewStatus.MANUALLY_APPROVED) {
    throw new ApiError(400, "This profile is already approved", "ALREADY_APPROVED")
  }

  const updated = await prisma.merchantProfile.update({
    where: { id: profile.id },
    data : {
      reviewStatus     : ProfileReviewStatus.MANUALLY_APPROVED,
      reviewedAt        : new Date(),
      reviewedByAdminId: actorId,
      rejectionReason   : null,
    },
  })

  serviceLog.info({ merchantId, profileId: profile.id, actorId }, "Merchant profile approved")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_profile.approved",
    entityType : "MerchantProfile",
    entityId   : profile.id,
    changes    : { before: { reviewStatus: profile.reviewStatus }, after: { reviewStatus: "MANUALLY_APPROVED" } },
  })

  return updated
}

//* Reject — blocks publish, and force-unpublishes if it was already live
//* (same "the flag wins" reasoning as compliance never leaving a known
//* issue silently live). Notifies the merchant in-app so they know to fix it.

export async function rejectMerchantProfile(
  merchantId: string,
  reason  : string,
  actorId : string,
  scope   : AdminScopeContext,
) {
  if (!reason?.trim()) throw new ApiError(400, "A reason is required to reject a profile", "REASON_REQUIRED")

  const { profile } = await getProfileWithScope(merchantId, scope)
  if (profile.reviewStatus === ProfileReviewStatus.MANUALLY_REJECTED) {
    throw new ApiError(400, "This profile is already rejected", "ALREADY_REJECTED")
  }

  const wasPublished = profile.isPublished

  const [updated] = await prisma.$transaction([
    prisma.merchantProfile.update({
      where: { id: profile.id },
      data : {
        reviewStatus     : ProfileReviewStatus.MANUALLY_REJECTED,
        reviewedAt        : new Date(),
        reviewedByAdminId: actorId,
        rejectionReason   : reason.trim(),
        isPublished        : false,
        publishedAt        : wasPublished ? null : profile.publishedAt,
      },
    }),
    prisma.merchantNotification.create({
      data: {
        merchantId,
        type   : MerchantNotificationType.PROFILE_REJECTED,
        title  : "Your public profile was rejected",
        message: reason.trim(),
      },
    }),
  ])

  serviceLog.warn({ merchantId, profileId: profile.id, actorId, wasPublished }, "Merchant profile rejected")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_profile.rejected",
    entityType : "MerchantProfile",
    entityId   : profile.id,
    changes    : { before: { reviewStatus: profile.reviewStatus, isPublished: wasPublished }, after: { reviewStatus: "MANUALLY_REJECTED", isPublished: false } },
    metadata   : { reason: reason.trim(), forceUnpublished: wasPublished },
  })

  return updated
}

//* Powers the sidebar's Profiles nav dot — gated on MERCHANTS_PROFILES_MODERATE
//* specifically (not the broader READ), per explicit direction: only
//* admins who can actually act on a flagged profile get nudged about one.
export async function hasFlaggedProfilesForCountries(countryIds: string[]): Promise<boolean> {
  if (countryIds.length === 0) return false
  const flagged = await prisma.merchantProfile.findFirst({
    where : { reviewStatus: ProfileReviewStatus.FLAGGED, merchantAccount: { countryId: { in: countryIds }, deletedAt: null } },
    select: { id: true },
  })
  return !!flagged
}
