import { prisma, DocumentStatus, type OutletClearanceStatus } from "@repo/db"
import { compliance, ComplianceUnavailableError, type OutletClearanceItem } from "@/lib/compliance"
import path from "node:path"
import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { R2Service } from "@/lib/r2"
import { assertOwnedKey, merchantDocumentKeyPrefix } from "@/lib/r2/ownedKeys"
import { SYSTEM_USER_ID } from "@/constants/system"
import { getOutletDocumentRequirements } from "./merchant.document.service"

/*
 * Row shape returned to the merchant dashboard — kept as a local type (not the
 * @repo/types OutletDocumentStatusRow) so `status` can be Prisma's
 * DocumentStatus directly; the shared type is the fetch-boundary contract.
 * Same pattern as merchant.accountDocument.service.ts's local row type.
 */
type ActionStatus =
  | "MISSING" | "NOT_UPLOADED" | "PENDING_REVIEW" | "APPROVED" | "EXPIRING_SOON" | "EXPIRED" | "REJECTED"

/*
 * OUTLET-scoped documents — the per-physical-location counterpart to
 * merchant.accountDocument.service.ts. Same "every replace is a new versioned
 * row, never an in-place overwrite" rule (compliance/audit history matters
 * once an outlet is live). A CRITICAL required outlet document that isn't
 * APPROVED holds the outlet at clearanceStatus PENDING_DOCUMENTS — see
 * recomputeOutletClearance, called on every upsert / admin review.
 */

const serviceLog = logger.child({ module: "merchant-outlet-document-service" })
const ALLOWED_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024

interface OutletCtx {
  id          : string
  cityId      : string
  countryId   : string
  merchantTypeId: string
  merchantUserId: string | null
}

async function loadOwnedOutlet(merchantId: string, outletId: string): Promise<OutletCtx> {
  const outlet = await prisma.outlet.findUnique({
    where : { id: outletId },
    select: {
      id: true, merchantId: true, cityId: true, deletedAt: true,
      merchant: { select: { id: true, status: true, countryId: true, merchantTypeId: true, userId: true, deletedAt: true } },
    },
  })
  // Another merchant's outlet answers exactly like a missing one (principle 6).
  if (!outlet || outlet.deletedAt || outlet.merchantId !== merchantId) {
    throw new ApiError(404, "Outlet not found", "NOT_FOUND")
  }
  if (outlet.merchant.deletedAt || outlet.merchant.status !== "ACTIVE") {
    throw new ApiError(403, "Your account is not active", "ACCOUNT_INACTIVE")
  }
  return {
    id: outlet.id, cityId: outlet.cityId,
    countryId: outlet.merchant.countryId, merchantTypeId: outlet.merchant.merchantTypeId,
    merchantUserId: outlet.merchant.userId,
  }
}

function severityOf(s: string): "LOW" | "MEDIUM" | "CRITICAL" {
  return s === "CRITICAL" ? "CRITICAL" : s === "LOW" ? "LOW" : "MEDIUM"
}

// ─── Status ──────────────────────────────────────────────────────────────────

export async function getOutletDocumentStatus(
  merchantId: string,
  outletId: string,
) {
  const outlet = await loadOwnedOutlet(merchantId, outletId)

  const [requirements, currentDocs] = await Promise.all([
    getOutletDocumentRequirements(outlet),
    prisma.outletDocument.findMany({ where: { outletId, supersededAt: null } }),
  ])
  const byType = new Map(currentDocs.map((d) => [d.documentTypeId, d]))
  const now = new Date()

  return requirements.map((type) => {
    const isRequired = type.merchantTypeConfigs[0]?.isRequired ?? type.isRequired
    const doc = byType.get(type.id) ?? null

    let actionStatus: ActionStatus
    if (!doc || doc.status === DocumentStatus.WITHDRAWN) {
      actionStatus = isRequired ? "MISSING" : "NOT_UPLOADED"
    } else if (doc.status === DocumentStatus.REJECTED) {
      actionStatus = "REJECTED"
    } else if (doc.status === DocumentStatus.EXPIRED) {
      actionStatus = "EXPIRED"
    } else if (doc.status === DocumentStatus.PENDING) {
      actionStatus = "PENDING_REVIEW"
    } else if (doc.expiryDate && doc.expiryDate < now) {
      actionStatus = "EXPIRED"
    } else if (doc.expiryDate && (doc.expiryDate.getTime() - now.getTime()) < type.expiryWarningDays * 86_400_000) {
      actionStatus = "EXPIRING_SOON"
    } else {
      actionStatus = "APPROVED"
    }

    return {
      documentTypeId  : type.id,
      documentTypeName: type.name,
      isRequired,
      requiresExpiry  : type.requiresExpiry,
      severity        : severityOf(type.complianceSeverity),
      instructions    : type.instructions,
      sampleUrl       : type.sampleUrl,
      actionStatus,
      currentDocument : doc ? {
        id             : doc.id,
        documentTypeId : doc.documentTypeId,
        status         : doc.status,
        documentName   : doc.documentName,
        mimeType       : doc.mimeType,
        issueDate      : doc.issueDate?.toISOString() ?? null,
        expiryDate     : doc.expiryDate?.toISOString() ?? null,
        rejectionReason: doc.rejectionReason,
        revisionNotes  : doc.revisionNotes,
        uploadedAt     : doc.submittedAt.toISOString(),
        version        : doc.version,
      } : null,
    }
  })
}

// ─── Upload ──────────────────────────────────────────────────────────────────

interface PresignInput { fileName: string; mimeType: string; documentTypeId: string }

const outletDocumentFolder = (outletId: string, documentTypeId: string) => `outlet-${outletId}-${documentTypeId}`

export async function presignOutletDocumentUpload(merchantId: string, outletId: string, input: PresignInput) {
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType)) {
    throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  }
  const outlet = await loadOwnedOutlet(merchantId, outletId)

  const reqs = await getOutletDocumentRequirements(outlet)
  if (!reqs.some((t) => t.id === input.documentTypeId)) {
    throw new ApiError(400, "This document type does not apply to this outlet", "DOCUMENT_TYPE_INVALID")
  }

  const extension  = path.extname(input.fileName).replace(".", "")
  const storageKey = R2Service.generateStorageKey(outlet.merchantUserId ?? merchantId, outletDocumentFolder(outletId, input.documentTypeId), extension)
  const uploadUrl  = await R2Service.generateUploadUrl(storageKey, input.mimeType)
  return { uploadUrl, storageKey }
}

interface UpsertInput {
  documentTypeId : string
  storageKey     : string
  documentName?  : string
  fileSize?      : number
  mimeType?      : string
  documentNumber?: string
  issueDate?     : string | Date
  expiryDate?    : string | Date
}

export async function upsertOutletDocument(merchantId: string, outletId: string, input: UpsertInput) {
  if (input.mimeType && !ALLOWED_MIME_TYPES.includes(input.mimeType)) {
    throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  }
  if (typeof input.fileSize === "number" && input.fileSize > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, "File exceeds the maximum allowed size", "FILE_TOO_LARGE")
  }

  const outlet = await loadOwnedOutlet(merchantId, outletId)
  const reqs = await getOutletDocumentRequirements(outlet)
  const type = reqs.find((t) => t.id === input.documentTypeId)
  if (!type) throw new ApiError(400, "This document type does not apply to this outlet", "DOCUMENT_TYPE_INVALID")
  if (type.requiresExpiry && !input.expiryDate) {
    throw new ApiError(400, "This document requires an expiry date", "EXPIRY_REQUIRED")
  }
  // Same owner segment and folder presignOutletDocumentUpload signs with.
  assertOwnedKey(input.storageKey, merchantDocumentKeyPrefix(outlet.merchantUserId ?? merchantId, outletDocumentFolder(outletId, input.documentTypeId)))

  const existing = await prisma.outletDocument.findFirst({
    where: { outletId, documentTypeId: input.documentTypeId, supersededAt: null, status: { not: DocumentStatus.WITHDRAWN } },
  })

  /*
   * A replacement can take away the outlet's only approved critical document,
   * so Go's Compliance closes the outlet BEFORE the change (hold-before-write).
   * If it cannot be reached the upload is refused: a document change must never
   * leave a stale CLEARED behind for the readers that trust the column. A first
   * upload for a type with no current document can only help, so it needs none.
   */
  if (existing) await holdOutletClearance(outletId)

  const now = new Date()
  const [newDoc] = await prisma.$transaction([
    prisma.outletDocument.create({
      data: {
        outletId,
        documentTypeId: input.documentTypeId,
        storageKey    : input.storageKey,
        documentName  : input.documentName ?? null,
        fileSize      : input.fileSize ?? null,
        mimeType      : input.mimeType ?? null,
        documentNumber: input.documentNumber ?? null,
        issueDate     : input.issueDate ? new Date(input.issueDate) : null,
        expiryDate    : input.expiryDate ? new Date(input.expiryDate) : null,
        status        : DocumentStatus.PENDING,
        version       : (existing?.version ?? 0) + 1,
      },
    }),
    ...(existing ? [prisma.outletDocument.update({ where: { id: existing.id }, data: { supersededAt: now } })] : []),
  ])
  if (existing) {
    await prisma.outletDocument.update({ where: { id: existing.id }, data: { supersededBy: newDoc.id } })
  }

  serviceLog.info({ merchantId, outletId, documentTypeId: input.documentTypeId, version: newDoc.version }, "Outlet document submitted")
  auditService.log({
    // A merchant self-service action: the actor column references AdminUser,
    // so it is the system user and the merchant is named in metadata (as for
    // outlet.flagged and payout-account changes). A merchant user id here
    // violated the foreign key and the event was silently dropped.
    adminUserId: SYSTEM_USER_ID,
    action     : "outlet_document.submitted",
    entityType : "OutletDocument",
    entityId   : newDoc.id,
    changes    : { after: { outletId, documentTypeId: input.documentTypeId, version: newDoc.version } },
    metadata   : { merchantId, merchantUserId: outlet.merchantUserId },
  })

  // Go decides the new verdict now that the document has committed. If it cannot,
  // the outlet stays closed (the hold) and Go's reconciliation repairs it.
  await recomputeOutletClearance(outletId)

  return newDoc
}

export async function getOutletDocumentViewUrl(merchantId: string, outletId: string, documentId: string) {
  await loadOwnedOutlet(merchantId, outletId)
  const doc = await prisma.outletDocument.findUnique({ where: { id: documentId }, select: { outletId: true, storageKey: true } })
  if (!doc || doc.outletId !== outletId) throw new ApiError(404, "Document not found", "NOT_FOUND")
  return { url: await R2Service.generateViewUrl(doc.storageKey) }
}

// ─── Clearance ───────────────────────────────────────────────────────────────

/*
 * Outlet.clearanceStatus is decided and written ONLY by the Go backend's
 * Compliance module (merchant PLAN 1.7/1.8): Express never computes or writes
 * it. These two calls are how the document workflows stay safe while the
 * workflows themselves are still Express's:
 *
 *   holdOutletClearance      — BEFORE a change that can reduce clearance. Go
 *                              closes the outlet first; if Go cannot be asked
 *                              the change is refused (503).
 *   recomputeOutletClearance — AFTER the change commits. Best effort: a failure
 *                              leaves the outlet closed (never approval), and
 *                              Go's reconciliation repairs it.
 */
const CLEARANCE_UNAVAILABLE_MESSAGE = "Document clearance can't be updated right now. Please try again in a moment."

export async function holdOutletClearance(outletId: string): Promise<void> {
  try {
    await compliance.hold(outletId)
  } catch (err) {
    if (err instanceof ComplianceUnavailableError) {
      serviceLog.error({ outletId, cause: err.reason, status: err.status }, "Clearance hold unavailable; document change refused")
      throw new ApiError(503, CLEARANCE_UNAVAILABLE_MESSAGE, "CLEARANCE_UNAVAILABLE")
    }
    throw err
  }
}

/** Go's verdict after the change, or null when it could not be obtained. */
export async function recomputeOutletClearance(outletId: string): Promise<OutletClearanceStatus | null> {
  try {
    const v = await compliance.recompute(outletId)
    return v?.status ?? null
  } catch (err) {
    if (err instanceof ComplianceUnavailableError) {
      serviceLog.warn({ outletId, cause: err.reason, status: err.status }, "Clearance recompute unavailable; the outlet stays closed until reconciled")
      return null
    }
    throw err
  }
}

/*
 * The per-document breakdown behind an outlet's PENDING_DOCUMENTS clearance —
 * Go's LIVE itemised verdict (never the stored value). Fails closed: when Go
 * cannot be asked the caller gets a 503, never a guess.
 */
export async function getOutletCriticalDocuments(outletId: string): Promise<OutletClearanceItem[]> {
  try {
    const v = await compliance.check(outletId)
    return v?.documents ?? []
  } catch (err) {
    if (err instanceof ComplianceUnavailableError) {
      serviceLog.error({ outletId, cause: err.reason, status: err.status }, "Clearance check unavailable")
      throw new ApiError(503, CLEARANCE_UNAVAILABLE_MESSAGE, "CLEARANCE_UNAVAILABLE")
    }
    throw err
  }
}
