import { prisma, DocumentStatus } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import type { AdminScopeContext } from "@repo/types/backend"
import { AdminPermissions, type AdminPermissionKey } from "@repo/types/enums"
import { getMerchantComplianceIssues, getMerchantOperationalIssues } from "./admin.merchant.compliance.service"
import { getDuplicatePayoutFlags } from "./admin.merchant.payout.service"
import { presentPayoutAccount } from "@/modules/merchant"
import { assertMerchantDocumentReviewableByActor } from "./admin.merchant.compliance-case.service"
import { decideApplicationDocument } from "./admin.applicationDocument.guard"

const serviceLog = logger.child({ module: "merchant-ops-service" })

//* Merchant applications and their review are the Go backend's (merchant PLAN
//* Part 2), routed to it by the gateway. The documents' own decisions stay here
//* until Compliance's document workflow moves (Part 3).

//* Scope helper

// Exported for admin.merchant.compliance.service.ts's MISSING-document scan,
// which needs the same scope filter directly against MerchantAccount rather
// than through the MerchantDocument -> merchant relation.
export function buildMerchantScopeFilter(scope: AdminScopeContext, requestedCountryId?: string) {
  if (scope.isGlobal) {
    return requestedCountryId ? { countryId: requestedCountryId } : {}
  }
  const allowedCountries = requestedCountryId && scope.countryIds.includes(requestedCountryId)
    ? [requestedCountryId]
    : scope.countryIds
  return { countryId: { in: allowedCountries } }
}

//* Approve a merchant document

export async function approveDocument(
  documentId: string,
  actorId   : string,
  actorScope: AdminScopeContext,
  actorPermissions: readonly string[],
) {
  const doc = await prisma.merchantDocument.findUnique({
    where  : { id: documentId },
    include: {
      application: { select: { id: true, countryId: true } },
      merchant     : { select: { id: true, countryId: true } },
    },
  })

  if (!doc) throw new ApiError(404, "Document not found", "NOT_FOUND")
  if (doc.status === DocumentStatus.APPROVED) {
    throw new ApiError(400, "Document is already approved", "ALREADY_APPROVED")
  }

  const countryId = doc.application?.countryId ?? doc.merchant?.countryId
  if (!countryId) throw new ApiError(400, "Document has no parent scope", "SCOPE_MISSING")

  if (!actorScope.isGlobal && !actorScope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This document is outside your scope", "SCOPE_FORBIDDEN")
  }

  // 2026-08-26 refinement (CLAUDE.md) — a merchant-account document (not an
  // application-time one) currently tied to an active compliance case can
  // only be reviewed by that case's claimed owner. A no-op if no case
  // exists for this merchant+documentType (e.g. a future non-compliance
  // account-document flow) — see assertMerchantDocumentReviewableByActor.
  if (doc.merchantId) {
    await assertMerchantDocumentReviewableByActor(doc.merchantId, doc.documentTypeId, actorId)
  }

  const change = {
    data: {
      status         : DocumentStatus.APPROVED,
      approvedAt     : new Date(),
      reviewedAt     : new Date(),
      rejectionReason: null,
      revisionNotes  : null,
    },
  }
  // An application's document is decided by the reviewer holding its case; a
  // merchant's own is a compliance matter (above).
  const updated = doc.merchantId || !doc.applicationId
    ? await prisma.merchantDocument.update({ where: { id: documentId }, ...change, include: { documentType: true } })
    : await decideApplicationDocument({ kind: "merchant", applicationId: doc.applicationId, documentId }, actorId, actorPermissions,
      (tx) => tx.merchantDocument.update({ where: { id: documentId }, ...change, include: { documentType: true } }))

  serviceLog.info({ documentId, actorId }, "Merchant document approved")

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_document.approved",
    entityType : "MerchantDocument",
    entityId   : documentId,
    changes    : {
      before: { status: doc.status },
      after : { status: DocumentStatus.APPROVED },
    },
  })

  return updated
}

//* Reject a merchant document

export async function rejectDocument(
  documentId     : string,
  rejectionReason: string,
  revisionNotes  : string | undefined,
  actorId        : string,
  actorScope     : AdminScopeContext,
  actorPermissions: readonly string[],
) {
  const doc = await prisma.merchantDocument.findUnique({
    where  : { id: documentId },
    include: {
      application: { select: { id: true, countryId: true } },
      merchant     : { select: { id: true, countryId: true } },
    },
  })

  if (!doc) throw new ApiError(404, "Document not found", "NOT_FOUND")
  if (doc.status === DocumentStatus.REJECTED) {
    throw new ApiError(400, "Document is already rejected", "ALREADY_REJECTED")
  }

  const countryId = doc.application?.countryId ?? doc.merchant?.countryId
  if (!countryId) throw new ApiError(400, "Document has no parent scope", "SCOPE_MISSING")

  if (!actorScope.isGlobal && !actorScope.countryIds.includes(countryId)) {
    throw new ApiError(403, "This document is outside your scope", "SCOPE_FORBIDDEN")
  }

  // 2026-08-26 refinement (CLAUDE.md) — see approveDocument's identical
  // gate above. For a compliance-linked document this is what the admin
  // dashboard frames as "send back for revision" (REJECTED + revisionNotes
  // is already exactly that shape — no rejecting outright, just this).
  if (doc.merchantId) {
    await assertMerchantDocumentReviewableByActor(doc.merchantId, doc.documentTypeId, actorId)
  }

  const change = {
    data: {
      status         : DocumentStatus.REJECTED,
      rejectedAt     : new Date(),
      reviewedAt     : new Date(),
      rejectionReason,
      revisionNotes  : revisionNotes || null,
      approvedAt     : null,
    },
  }
  // An application's document is decided by the reviewer holding its case; a
  // merchant's own is a compliance matter (above).
  const updated = doc.merchantId || !doc.applicationId
    ? await prisma.merchantDocument.update({ where: { id: documentId }, ...change, include: { documentType: true } })
    : await decideApplicationDocument({ kind: "merchant", applicationId: doc.applicationId, documentId }, actorId, actorPermissions,
      (tx) => tx.merchantDocument.update({ where: { id: documentId }, ...change, include: { documentType: true } }))

  serviceLog.warn({ documentId, actorId, rejectionReason }, "Merchant document rejected")

  auditService.log({
    adminUserId: actorId,
    action     : "merchant_document.rejected",
    entityType : "MerchantDocument",
    entityId   : documentId,
    changes    : {
      before: { status: doc.status },
      after : { status: DocumentStatus.REJECTED, rejectionReason },
    },
    metadata: { revisionNotes },
  })

  return updated
}

//* The account directory (list, export, one account's own data) is the Go
//* backend's (merchant PLAN 1.6), routed to it by the gateway. What stays here
//* is what belongs to Compliance and Finance, until their modules move.

//* Get one merchant account

/*
 * One account's Compliance and Finance slice: its documents, the compliance
 * issues computed from them, and its payout accounts (identifiers masked).
 * The ERP merges it with the Go backend's account read (the merchant's own
 * data: identity, outlets, readiness, suspensions). Out of scope is 404.
 */
export async function getMerchantAccountOperations(merchantId: string, actorScope: AdminScopeContext, actorPermissions: AdminPermissionKey[] = []) {
  const account = await prisma.merchantAccount.findUnique({
    where  : { id: merchantId },
    include: {
      documents: {
        where  : { supersededAt: null },
        include: { documentType: { select: { id: true, name: true, expiryWarningDays: true } } },
        orderBy: { uploadedAt: "desc" },
      },
      payoutAccounts: {
        where  : { deletedAt: null },
        include: {
          countryPaymentMethod: {
            include: { paymentMethod: { select: { name: true, type: true, code: true } } },
          },
        },
      },
    },
  })

  if (!account || account.deletedAt || (!actorScope.isGlobal && !actorScope.countryIds.includes(account.countryId))) {
    throw new ApiError(404, "Merchant account not found", "NOT_FOUND")
  }

  // Compliance visibility is its own permission (MERCHANTS_COMPLIANCE_READ) —
  // an admin who can read the merchant directory but wasn't granted
  // compliance access gets no `compliance` field at all, not an empty one.
  const canReadCompliance = actorPermissions.includes(AdminPermissions.MERCHANTS_COMPLIANCE_READ)
  const [complianceIssues, operationalIssues] = canReadCompliance
    ? await Promise.all([getMerchantComplianceIssues(merchantId, actorScope), getMerchantOperationalIssues(merchantId, actorScope)])
    : [null, null]
  const compliance = complianceIssues && {
    hasIssues    : complianceIssues.some((i) => i.issueStatus !== "WAIVED") || !!operationalIssues?.hasMissingPayoutAccount,
    missingCount : complianceIssues.filter((i) => i.issueStatus === "MISSING").length,
    expiredCount : complianceIssues.filter((i) => i.issueStatus === "EXPIRED").length,
    expiringCount: complianceIssues.filter((i) => i.issueStatus === "EXPIRING_SOON").length,
    issues       : complianceIssues,
    // Operational (non-document) issue — see admin.merchant.compliance.service.ts's
    // getMerchantOperationalIssues for why this isn't folded into `issues`.
    hasMissingPayoutAccount: !!operationalIssues?.hasMissingPayoutAccount,
  }

  // Duplicate bank/mobile-money account detection, only for an admin who holds
  // payout-management access (not a side channel to anyone who can view).
  const canManagePayouts = actorPermissions.includes(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE)
  const duplicateFlags = canManagePayouts
    ? await getDuplicatePayoutFlags(merchantId, account.countryId)
    : new Map<string, number>()
  // Payout account identifiers are encrypted at rest; presentPayoutAccount()
  // strips the ciphertext and attaches `masked`.
  const payoutAccounts = account.payoutAccounts.map((p) => ({
    ...presentPayoutAccount(p, { includeRiskSignals: canManagePayouts }),
    duplicateElsewhere: duplicateFlags.get(p.id) ?? 0,
  }))

  return { documents: account.documents, payoutAccounts, compliance }
}

//* The account lifecycle (suspend, reinstate, ban; unban is refused: a ban
//* is terminal) is the Go backend's (merchant PLAN 1.6), routed to it by
//* the gateway. It writes neither payout accounts (Finance) nor the person.
