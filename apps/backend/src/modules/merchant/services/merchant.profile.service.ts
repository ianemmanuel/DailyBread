import { prisma, ProfileReviewStatus, PayoutVerificationStatus, OutletAdminStatus } from "@repo/db"
import { logger } from "@/lib/pino/logger"
import { R2Service } from "@/lib/r2/r2.service"
import type { MerchantGoLiveStatus, MerchantGoLiveBlocker } from "@repo/types/backend"
import { notTemporarilyClosedWhere } from "@/lib/outlet/temporaryClosure"

/*
 * The merchant profile's WRITES (create/update, media, publish, unpublish, the
 * moderation flags) and its reads for the merchant are the Go backend's
 * (merchant PLAN 1.7): Go is the single writer of MerchantProfile, routed by
 * the gateway. What stays here is what other Express modules still import:
 * the live go-live status (the merchant session and the outlet/meals gates) and
 * the signing of a profile's private media for the ERP's moderation page.
 */
const serviceLog = logger.child({ module: "merchant-profile-service" })

/*
 * The bucket is private, so a stored key is only ever useful as a short-lived
 * signed URL. Exported because the ADMIN moderation surface needs exactly the
 * same treatment: /merchants/profiles/[id] has to show the logo and cover, or a
 * moderator cannot act on an inappropriate image. Admin importing merchant is
 * allowed (the ban is the other direction); duplicating the signing would give
 * two places that could drift on how a failure degrades.
 */
export async function signProfileMediaUrls(
  profile: { logoStorageKey: string | null; coverStorageKey: string | null },
): Promise<{ logoUrl: string | null; coverImageUrl: string | null }> {
  const [logoUrl, coverImageUrl] = await Promise.all([
    signOrNull(profile.logoStorageKey),
    signOrNull(profile.coverStorageKey),
  ])
  return { logoUrl, coverImageUrl }
}

async function signOrNull(storageKey: string | null): Promise<string | null> {
  if (!storageKey) return null
  try {
    return await R2Service.generateViewUrl(storageKey)
  } catch (err) {
    serviceLog.warn({ err, storageKey }, "Failed to sign profile media URL")
    return null
  }
}

//* Go-live status — payout + profile + outlet, following how Uber Eats /
//* Bolt Food gate a merchant's storefront going live. Computed live, never
//* stored (see MerchantGoLiveStatus).

export async function getMerchantGoLiveStatus(merchantId: string): Promise<MerchantGoLiveStatus> {
  const [verifiedPayoutCount, currentPayoutAccount, activeOutletCount, profile] = await Promise.all([
    prisma.merchantPayoutAccount.count({
      where: { merchantId, isActive: true, deletedAt: null, verificationStatus: PayoutVerificationStatus.VERIFIED },
    }),
    // The account the setup UI should describe — the default one, else the
    // most recently added active one. Readiness still keys only off a
    // VERIFIED count above; this is for the "why not done yet" wording.
    prisma.merchantPayoutAccount.findFirst({
      where  : { merchantId, isActive: true, deletedAt: null },
      orderBy: [{ isDefault: "desc" }, { createdAt: "desc" }],
      select : { verificationStatus: true },
    }),
    prisma.outlet.count({
      where: {
        merchantId, deletedAt: null,
        merchantDisabledAt  : null,                       // a merchant-deactivated outlet doesn't count
        status            : "ACTIVE",                  // the lifecycle (Go's)
        adminStatus       : OutletAdminStatus.ACTIVE,  // the compliance marker
        clearanceStatus   : "CLEARED",
        reviewStatus      : { not: "MANUALLY_REJECTED" },
        ...notTemporarilyClosedWhere(new Date()),
      },
    }),
    prisma.merchantProfile.findUnique({
      where : { merchantAccountId: merchantId },
      select: { isPublished: true, reviewStatus: true },
    }),
  ])

  const hasVerifiedPayoutAccount = verifiedPayoutCount > 0
  const hasActiveOutlet          = activeOutletCount > 0
  const hasProfile               = !!profile
  const isProfileReviewClear     = profile
    ? profile.reviewStatus === ProfileReviewStatus.AUTO_APPROVED || profile.reviewStatus === ProfileReviewStatus.MANUALLY_APPROVED
    : false

  const blockers: MerchantGoLiveBlocker[] = []
  if (!hasVerifiedPayoutAccount) blockers.push("VERIFIED_PAYOUT_ACCOUNT")
  if (!hasProfile) blockers.push("PROFILE")
  else if (!isProfileReviewClear) blockers.push("PROFILE_UNDER_REVIEW")
  if (!hasActiveOutlet) blockers.push("OUTLET")

  return {
    hasVerifiedPayoutAccount,
    payoutAccountState: currentPayoutAccount?.verificationStatus ?? "NONE",
    hasActiveOutlet,
    hasProfile,
    isProfileReviewClear,
    isPublished: profile?.isPublished ?? false,
    canGoLive  : blockers.length === 0,
    blockers,
  }
}
