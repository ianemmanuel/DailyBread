import { prisma, PayoutVerificationStatus, PayoutHoldStatus, AdminUserStatus, AdminScopeType } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { AdminPermissions } from "@repo/types/enums"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { createAdminNotification } from "./admin.notification.service"
import { assertPayoutReviewClaimedByActor } from "./admin.payoutReview.service"
import { effectivelyHoldsWhere } from "@/lib/permissions/effective"
import { presentPayoutDecision } from "@/modules/merchant"

// An admin's reason is free text and may quote an account number. It is kept on
// the row and in the audit log, never in this one.
const serviceLog = logger.child({ module: "admin-merchant-payout-service" })

/*
 * Roadmap Phase 1 (see CLAUDE.md) — the one hard blocker in merchant
 * management: addPayoutAccount (merchant.payout.service.ts) always creates a
 * PENDING account and only ever moves it forward via triggerVerification,
 * which is explicitly a no-op today ("Future: dispatch to a queue...").
 * Nothing anywhere used to move an account to VERIFIED — a merchant could
 * never actually get paid. This is the admin-side manual-verify path;
 * the real provider integration (Stripe/Daraja/etc.) is a separate,
 * later decision, not blocking this fix.
 */

/*
 * Load a payout account addressed by its own (opaque, unique) id, constrained
 * to the actor's admin scope. Missing, removed, out of scope and, on the routes
 * that carry a merchant id in the path, another merchant's: one identical 404,
 * so the id space can't be probed.
 */
async function loadPayoutAccountInScope(
  accountId: string,
  actorScope: AdminScopeContext,
  expectedMerchantId?: string,
) {
  const account = await prisma.merchantPayoutAccount.findUnique({
    where  : { id: accountId },
    include: { merchant: { select: { id: true, countryId: true, legalBusinessName: true } } },
  })
  if (
    !account || account.deletedAt ||
    (!actorScope.isGlobal && !actorScope.countryIds.includes(account.merchant.countryId)) ||
    (expectedMerchantId && account.merchantId !== expectedMerchantId)
  ) {
    throw new ApiError(404, "Payout account not found", "NOT_FOUND")
  }
  return account
}

/*
 * What an admin's decision answers with: where the account stands now, and the
 * masked identifier that says which account it is. An allowlist: the encrypted
 * identifiers, their lookup hashes and the provider's verification detail are
 * not in it, nor is any column added later. maskedDetails leaves as `masked`,
 * through presentPayoutDecision.
 */
const DECISION_SELECT = {
  id                     : true,
  merchantId             : true,
  verificationStatus     : true,
  verificationFailureCode: true,
  failureReason          : true,
  verifiedAt             : true,
  reviewedAt             : true,
  isActive               : true,
  isDefault              : true,
  deactivatedAt          : true,
  deactivationReason     : true,
  maskedDetails          : true,
} as const

/*
 * §12 — an admin may resolve a REQUIRES_REVIEW account or verify a PENDING
 * one (risk / uncertainty / a country the provider can't auto-verify), but
 * MUST NOT flip a definitive provider rejection to VERIFIED "because they
 * want to". A FAILED account whose failure came from the provider looking at
 * it and rejecting a field / the account itself (INVALID_ACCOUNT /
 * PROVIDER_REJECTED via the automatic path) is not manually verifiable —
 * the merchant has to fix and re-add. A MANUAL_REJECTION, or a legacy FAILED
 * with no code, stays admin discretion.
 */
const PROVIDER_DEFINITIVE_CODES = new Set(["INVALID_ACCOUNT", "PROVIDER_REJECTED"])

export function canManuallyVerify(account: {
  verificationStatus: string
  verificationMethod: string | null
  verificationFailureCode: string | null
}): { ok: true } | { ok: false; reason: string } {
  if (account.verificationStatus === "VERIFIED") return { ok: false, reason: "Payout account is already verified" }
  if (
    account.verificationStatus === "FAILED" &&
    account.verificationMethod === "FINANCE_BANK_RESOLUTION" &&
    account.verificationFailureCode != null &&
    PROVIDER_DEFINITIVE_CODES.has(account.verificationFailureCode)
  ) {
    return {
      ok: false,
      reason: "The payment provider rejected this account — it can't be verified manually. The merchant must correct and re-add it.",
    }
  }
  return { ok: true }
}

export async function verifyPayoutAccount(
  accountId : string,
  actorId   : string,
  actorScope: AdminScopeContext,
  expectedMerchantId?: string,
) {
  const account = await loadPayoutAccountInScope(accountId, actorScope, expectedMerchantId)
  // Exactly one admin owns a payout decision — no "unclaimed = anyone
  // may act" fallback, same rule resolveAppeal and the compliance
  // waive/notify/revoke actions enforce.
  await assertPayoutReviewClaimedByActor(accountId, actorId, actorScope)

  const gate = canManuallyVerify(account)
  if (!gate.ok) throw new ApiError(400, gate.reason, "VERIFY_NOT_ALLOWED")

  // A merchant whose accounts were all unverified has no payout destination.
  // Verifying the first one makes it the destination — otherwise money
  // would have nowhere to go until they happened to press "set default".
  const hasDefault = await prisma.merchantPayoutAccount.count({
    where: { merchantId: account.merchantId, isDefault: true, isActive: true, deletedAt: null },
  })

  const updated = await prisma.merchantPayoutAccount.update({
    where: { id: accountId },
    data : {
      verificationStatus     : PayoutVerificationStatus.VERIFIED,
      verificationMethod     : "MANUAL",
      verificationFailureCode: null,
      verifiedAt             : new Date(),
      verifiedBy             : actorId,
      // Who reviewed it and when — same convention as
      // MerchantApplication.reviewedById/reviewedAt.
      reviewedById           : actorId,
      reviewedAt             : new Date(),
      ...(hasDefault === 0 ? { isDefault: true } : {}),
      failureReason          : null,
    },
    select: DECISION_SELECT,
  })

  serviceLog.info({ merchantId: account.merchantId, accountId, actorId }, "Payout account manually verified")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout_account.verified",
    entityType : "MerchantPayoutAccount",
    entityId   : accountId,
    changes    : { before: { verificationStatus: account.verificationStatus }, after: { verificationStatus: "VERIFIED" } },
    metadata   : { merchantId: account.merchantId, method: "MANUAL" },
  })

  return presentPayoutDecision(updated)
}

/*
 * Roadmap VM-P2-02 (CLAUDE.md) — the one concretely useful, cheap fraud
 * signal identified: the same bank account number or mobile money number
 * reused across payout accounts belonging to *different* merchants. Not a
 * scoring engine — a per-account flag, computed on demand for the one
 * merchant being viewed (N small queries, N = that merchant's own payout
 * account count, which is always tiny — never a platform-wide scan).
 * Scoped to the same country only, deliberately: a shared account number
 * across countries is far less actionable, and this avoids any chance of
 * a country-scoped admin inferring another country's merchant data from a
 * cross-country match.
 *
 * CLAUDE.md #7 — the identifiers are now encrypted at rest, so the match
 * runs on the keyed HMAC blind-index columns (accountNumberHash /
 * mobileNumberHash) rather than plaintext equality. Rows created before
 * blind indexes existed have null hashes and simply don't match — there
 * are none today (the feature shipped with zero payout rows).
 */
export async function getDuplicatePayoutFlags(
  merchantId : string,
  countryId: string,
): Promise<Map<string, number>> {
  const accounts = await prisma.merchantPayoutAccount.findMany({
    where : { merchantId, deletedAt: null },
    select: { id: true, accountNumberHash: true, mobileNumberHash: true },
  })

  const flags = new Map<string, number>()
  for (const acct of accounts) {
    const hashes = [acct.accountNumberHash, acct.mobileNumberHash].filter((v): v is string => !!v)
    if (hashes.length === 0) continue

    const dupeCount = await prisma.merchantPayoutAccount.count({
      where: {
        merchantId : { not: merchantId },
        deletedAt: null,
        merchant   : { countryId },
        OR       : hashes.flatMap((h) => [{ accountNumberHash: h }, { mobileNumberHash: h }]),
      },
    })
    if (dupeCount > 0) flags.set(acct.id, dupeCount)
  }
  return flags
}

/*
 * CLAUDE.md #7 — merchant-level payout hold. Designed, not enforced: there is
 * no payout run in the system to gate on yet. Placing a hold sets
 * MerchantAccount.payoutHoldStatus = HELD and is surfaced on the merchant
 * detail page; the actual "skip this merchant in the payout batch" check
 * belongs to the money-movement work. Gated on the same
 * MERCHANTS_PAYOUT_ACCOUNTS_MANAGE permission as verify/reject.
 */
async function loadMerchantInScope(merchantId: string, actorScope: AdminScopeContext) {
  const merchant = await prisma.merchantAccount.findUnique({
    where : { id: merchantId },
    select: { id: true, countryId: true, legalBusinessName: true, payoutHoldStatus: true, payoutHoldReason: true },
  })
  // Out of scope answers as missing does.
  if (!merchant || (!actorScope.isGlobal && !actorScope.countryIds.includes(merchant.countryId))) {
    throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  }
  return merchant
}

export async function placePayoutHold(
  merchantId  : string,
  reason    : string,
  actorId   : string,
  actorScope: AdminScopeContext,
) {
  if (!reason?.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")
  const merchant = await loadMerchantInScope(merchantId, actorScope)
  if (merchant.payoutHoldStatus === PayoutHoldStatus.HELD) {
    throw new ApiError(400, "Payouts are already on hold for this merchant", "ALREADY_HELD")
  }

  const updated = await prisma.merchantAccount.update({
    where: { id: merchantId },
    data : {
      payoutHoldStatus  : PayoutHoldStatus.HELD,
      payoutHoldReason  : reason.trim(),
      payoutHoldPlacedAt: new Date(),
      payoutHoldPlacedBy: actorId,
    },
    select: { payoutHoldStatus: true, payoutHoldReason: true, payoutHoldPlacedAt: true, payoutHoldPlacedBy: true },
  })

  serviceLog.info({ merchantId, actorId }, "Payout hold placed")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout.hold_placed",
    entityType : "MerchantAccount",
    entityId   : merchantId,
    changes    : { before: { payoutHoldStatus: "NONE" }, after: { payoutHoldStatus: "HELD", reason: reason.trim() } },
    metadata   : { merchantName: merchant.legalBusinessName },
  })
  return updated
}

export async function releasePayoutHold(
  merchantId  : string,
  actorId   : string,
  actorScope: AdminScopeContext,
) {
  const merchant = await loadMerchantInScope(merchantId, actorScope)
  if (merchant.payoutHoldStatus !== PayoutHoldStatus.HELD) {
    throw new ApiError(400, "Payouts are not on hold for this merchant", "NOT_HELD")
  }

  const updated = await prisma.merchantAccount.update({
    where: { id: merchantId },
    data : {
      payoutHoldStatus  : PayoutHoldStatus.NONE,
      payoutHoldReason  : null,
      payoutHoldPlacedAt: null,
      payoutHoldPlacedBy: null,
    },
    select: { payoutHoldStatus: true, payoutHoldReason: true, payoutHoldPlacedAt: true, payoutHoldPlacedBy: true },
  })

  serviceLog.info({ merchantId, actorId }, "Payout hold released")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout.hold_released",
    entityType : "MerchantAccount",
    entityId   : merchantId,
    changes    : { before: { payoutHoldStatus: "HELD" }, after: { payoutHoldStatus: "NONE" } },
    metadata   : { merchantName: merchant.legalBusinessName, previousReason: merchant.payoutHoldReason },
  })
  return updated
}

export async function rejectPayoutAccount(
  accountId : string,
  reason    : string,
  actorId   : string,
  actorScope: AdminScopeContext,
  expectedMerchantId?: string,
) {
  if (!reason?.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")

  const account = await loadPayoutAccountInScope(accountId, actorScope, expectedMerchantId)
  await assertPayoutReviewClaimedByActor(accountId, actorId, actorScope)

  if (account.verificationStatus === PayoutVerificationStatus.FAILED) {
    throw new ApiError(400, "Payout account is already marked as failed", "ALREADY_FAILED")
  }

  const updated = await prisma.merchantPayoutAccount.update({
    where: { id: accountId },
    data : {
      verificationStatus     : PayoutVerificationStatus.FAILED,
      verificationMethod     : "MANUAL",
      verificationFailureCode: "MANUAL_REJECTION",
      reviewedById           : actorId,
      reviewedAt             : new Date(),
      failureReason          : reason.trim(),
      // A previous verifiedAt/verifiedBy (if this was VERIFIED and is now
      // being revoked) stays as historical fact, not cleared — the audit
      // log entry (with before/after) is the authoritative timeline.
    },
    select: DECISION_SELECT,
  })

  serviceLog.info({ merchantId: account.merchantId, accountId, actorId }, "Payout account rejected")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout_account.rejected",
    entityType : "MerchantPayoutAccount",
    entityId   : accountId,
    changes    : { before: { verificationStatus: account.verificationStatus }, after: { verificationStatus: "FAILED", failureReason: reason.trim() } },
    metadata   : { merchantId: account.merchantId },
  })

  return presentPayoutDecision(updated)
}

/*
 * ─── After a verification is final ───────────────────────────────────────────
 *
 * Reject is the wrong tool for an account that is already VERIFIED: it writes
 * verificationStatus FAILED, which claims the verification never succeeded and
 * leaves a timeline that contradicts itself. What an admin actually needs at
 * that point is either to take the account out of service, or to get a second
 * opinion without touching the merchant's ability to be paid.
 */

/**
 * Takes a payout account out of service.
 *
 * Deliberately NOT a verification failure — verificationStatus is untouched and
 * the deactivation is recorded on its own fields, mirroring City's
 * deactivatedAt / deactivationReason convention. The account stops being a
 * payout destination immediately (resolvePayoutDestination only considers
 * active accounts) and loses its default flag, so the merchant is prompted to
 * choose another rather than silently having none.
 */
export async function deactivatePayoutAccount(
  accountId : string,
  reason    : string,
  actorId   : string,
  actorScope: AdminScopeContext,
  expectedMerchantId?: string,
) {
  if (!reason?.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")

  const account = await loadPayoutAccountInScope(accountId, actorScope, expectedMerchantId)
  if (!account.isActive) {
    throw new ApiError(400, "This payout account is already deactivated", "ALREADY_DEACTIVATED")
  }

  const updated = await prisma.merchantPayoutAccount.update({
    where: { id: accountId },
    data : {
      isActive          : false,
      isDefault         : false,
      deactivatedAt     : new Date(),
      deactivatedById   : actorId,
      deactivationReason: reason.trim(),
    },
    select: DECISION_SELECT,
  })

  serviceLog.warn({ merchantId: account.merchantId, accountId, actorId }, "Payout account deactivated")
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout_account.deactivated",
    entityType : "MerchantPayoutAccount",
    entityId   : accountId,
    changes    : { before: { isActive: true }, after: { isActive: false, deactivationReason: reason.trim() } },
    metadata   : { merchantId: account.merchantId, verificationStatus: account.verificationStatus },
  })

  return presentPayoutDecision(updated)
}

/**
 * Raises a concern about an account whose review is already closed, for a
 * senior in-country finance admin to look at.
 *
 * Deliberately changes NOTHING about the account. It is not an escalation in
 * the review-workflow sense — that machinery only governs a live review, and
 * reopening a terminal verificationStatus would give "is this resolved?" two
 * answers. This is a notification plus an audit entry, which is exactly what
 * "get a second pair of eyes on this" means when the decision itself stands.
 *
 * Recipients are the same in-country holders of
 * MERCHANTS_PAYOUT_ACCOUNTS_RECEIVE_ESCALATION that a live escalation reaches —
 * the ceiling-only permission granted individually to senior reviewers.
 */
export async function flagPayoutAccountForReview(
  accountId : string,
  reason    : string,
  actorId   : string,
  actorScope: AdminScopeContext,
  expectedMerchantId?: string,
) {
  if (!reason?.trim()) throw new ApiError(400, "reason is required", "MISSING_FIELDS")

  const account = await loadPayoutAccountInScope(accountId, actorScope, expectedMerchantId)

  const merchant = await prisma.merchantAccount.findUniqueOrThrow({
    where : { id: account.merchantId },
    select: { countryId: true, legalBusinessName: true },
  })

  const recipients = await prisma.adminUser.findMany({
    where : {
      status     : AdminUserStatus.active,
      ...effectivelyHoldsWhere(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_RECEIVE_ESCALATION),
      scopes     : { some: { scopeType: AdminScopeType.COUNTRY, countryId: merchant.countryId } },
      // The admin raising the concern doesn't need to be told about it.
      id         : { not: actorId },
    },
    select: { id: true },
  })

  await Promise.all(recipients.map((r) => createAdminNotification({
    adminUserId: r.id,
    type       : "PAYOUT_ACCOUNT_ESCALATED",
    title      : "Verified payout account flagged",
    message    : `${merchant.legalBusinessName}'s verified payout account was flagged for a second look: ${reason.trim()}`,
    metadata   : { accountId },
  })))

  serviceLog.info(
    { merchantId: account.merchantId, accountId, actorId, notified: recipients.length },
    "Verified payout account flagged for senior review",
  )
  auditService.log({
    adminUserId: actorId,
    action     : "merchant_payout_account.flagged_for_review",
    entityType : "MerchantPayoutAccount",
    entityId   : accountId,
    changes    : { after: { reason: reason.trim() } },
    metadata   : { merchantId: account.merchantId, notifiedAdmins: recipients.length },
  })

  return { flagged: true, notified: recipients.length }
}
