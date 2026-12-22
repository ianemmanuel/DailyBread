import { prisma, DocumentStatus } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { AdminPermissions } from "@repo/types/enums"
import { ApiError } from "@/middleware/error"
import { logger } from "@/lib/pino/logger"
import { auditService } from "@/services/audit"
import { R2Service } from "@/lib/r2"
import { SYSTEM_USER_ID } from "@/constants/system"
import { getOutletDocumentRequirements } from "@/modules/merchant"
import { recomputeOutletClearance, holdOutletClearance } from "@/modules/merchant"
import { notifyMerchantOutletCompliance } from "./admin.outlet.notification.service"
import { decideApplicationDocument } from "./admin.applicationDocument.guard"

const serviceLog = logger.child({ module: "admin-outlet-document-service" })

type ActionStatus =
  | "MISSING" | "NOT_UPLOADED" | "PENDING_REVIEW" | "APPROVED" | "EXPIRING_SOON" | "EXPIRED" | "REJECTED"

async function loadOutletInScope(outletId: string, scope: AdminScopeContext) {
  const outlet = await prisma.outlet.findUnique({
    where : { id: outletId },
    select: {
      id: true, cityId: true, name: true, deletedAt: true,
      merchant: { select: { id: true, countryId: true, merchantTypeId: true, legalBusinessName: true } },
    },
  })
  if (!outlet || outlet.deletedAt) throw new ApiError(404, "Outlet not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(outlet.merchant.countryId)) {
    throw new ApiError(403, "This outlet is outside your scope", "SCOPE_FORBIDDEN")
  }
  return outlet
}

/*
 * An OutletDocument belongs to an outlet, or to an outlet application whose
 * outlet does not exist yet (merchant PLAN 2.5). Either permission opens the
 * route, so the one for the owner is required here. An application's document
 * out of scope or without its permission is 404.
 */
async function loadApplicationDoc(documentId: string, scope: AdminScopeContext, permissions: readonly string[]) {
  const doc = await prisma.outletDocument.findFirst({
    where  : { id: documentId, outletId: null },
    include: { outletApplication: { select: { id: true, countryId: true } } },
  })
  if (!doc?.outletApplication) return null
  const inScope = scope.isGlobal || scope.countryIds.includes(doc.outletApplication.countryId)
  if (!inScope || !permissions.includes(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ)) {
    throw new ApiError(404, "Document not found", "NOT_FOUND")
  }
  return { ...doc, applicationId: doc.outletApplication.id }
}

function requireOutletKey(permissions: readonly string[], key: string): void {
  if (!permissions.includes(key)) throw new ApiError(403, "You do not have permission to perform this action", "FORBIDDEN")
}

async function decideOutletApplicationDocument(
  doc: { id: string; applicationId: string; status: DocumentStatus }, actorId: string, permissions: readonly string[],
  data: { status: DocumentStatus; approvedAt: Date | null; rejectedAt?: Date; reviewedAt: Date; rejectionReason: string | null; revisionNotes: string | null },
) {
  const updated = await decideApplicationDocument({ kind: "outlet", applicationId: doc.applicationId, documentId: doc.id }, actorId, permissions,
    (tx) => tx.outletDocument.update({ where: { id: doc.id }, data }))
  auditService.log({
    adminUserId: actorId,
    action     : data.status === DocumentStatus.APPROVED ? "outlet_document.approved" : "outlet_document.rejected",
    entityType : "OutletDocument",
    entityId   : doc.id,
    changes    : { before: { status: doc.status }, after: { status: data.status } },
    metadata   : { outletApplicationId: doc.applicationId, ...(data.rejectionReason ? { reason: data.rejectionReason } : {}) },
  })
  return updated
}

async function loadDocInScope(documentId: string, scope: AdminScopeContext) {
  const doc = await prisma.outletDocument.findUnique({
    where  : { id: documentId },
    include: {
      documentType: { select: { name: true, complianceSeverity: true } },
      outlet: {
        select: {
          id: true, name: true, merchantId: true, cityId: true, adminStatus: true,
          merchant: { select: { countryId: true, legalBusinessName: true, businessEmail: true } },
        },
      },
    },
  })
  if (!doc?.outlet || !doc.outletId) throw new ApiError(404, "Document not found", "NOT_FOUND")
  if (!scope.isGlobal && !scope.countryIds.includes(doc.outlet.merchant.countryId)) {
    throw new ApiError(403, "This document is outside your scope", "SCOPE_FORBIDDEN")
  }
  return { ...doc, outletId: doc.outletId, outlet: doc.outlet }
}

function severityOf(s: string): "LOW" | "MEDIUM" | "CRITICAL" {
  return s === "CRITICAL" ? "CRITICAL" : s === "LOW" ? "LOW" : "MEDIUM"
}

// ─── Read ────────────────────────────────────────────────────────────────────

export async function getOutletDocumentsForAdmin(
  outletId: string,
  scope   : AdminScopeContext,
) {
  const outlet = await loadOutletInScope(outletId, scope)

  const [requirements, currentDocs] = await Promise.all([
    getOutletDocumentRequirements({
      countryId: outlet.merchant.countryId, merchantTypeId: outlet.merchant.merchantTypeId, cityId: outlet.cityId,
    }),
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
    } else if (doc.status === DocumentStatus.REJECTED) actionStatus = "REJECTED"
    else if (doc.status === DocumentStatus.EXPIRED) actionStatus = "EXPIRED"
    else if (doc.status === DocumentStatus.PENDING) actionStatus = "PENDING_REVIEW"
    else if (doc.expiryDate && doc.expiryDate < now) actionStatus = "EXPIRED"
    else if (doc.expiryDate && (doc.expiryDate.getTime() - now.getTime()) < type.expiryWarningDays * 86_400_000) actionStatus = "EXPIRING_SOON"
    else actionStatus = "APPROVED"

    return {
      documentTypeId  : type.id,
      documentTypeName: type.name,
      isRequired,
      requiresExpiry  : type.requiresExpiry,
      severity        : severityOf(type.complianceSeverity),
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
        version        : doc.version,
        submittedAt    : doc.submittedAt.toISOString(),
        reviewedAt     : doc.reviewedAt?.toISOString() ?? null,
      } : null,
    }
  })
}

export async function getOutletDocumentSignedUrlForAdmin(documentId: string, scope: AdminScopeContext, permissions: readonly string[]) {
  const applied = await loadApplicationDoc(documentId, scope, permissions)
  if (applied) return { url: await R2Service.generateViewUrl(applied.storageKey) }
  requireOutletKey(permissions, AdminPermissions.MERCHANTS_OUTLETS_READ)
  const doc = await loadDocInScope(documentId, scope)
  return { url: await R2Service.generateViewUrl(doc.storageKey) }
}

// ─── Review ──────────────────────────────────────────────────────────────────

export async function approveOutletDocument(documentId: string, actorId: string, scope: AdminScopeContext, permissions: readonly string[]) {
  const applied = await loadApplicationDoc(documentId, scope, permissions)
  if (applied) {
    if (applied.status === DocumentStatus.APPROVED) throw new ApiError(400, "Document is already approved", "ALREADY_APPROVED")
    const at = new Date()
    return decideOutletApplicationDocument(applied, actorId, permissions,
      { status: DocumentStatus.APPROVED, approvedAt: at, reviewedAt: at, rejectionReason: null, revisionNotes: null })
  }
  requireOutletKey(permissions, AdminPermissions.MERCHANTS_OUTLETS_MODERATE)
  const doc = await loadDocInScope(documentId, scope)
  if (doc.status === DocumentStatus.APPROVED) throw new ApiError(400, "Document is already approved", "ALREADY_APPROVED")

  const now = new Date()
  const updated = await prisma.outletDocument.update({
    where: { id: documentId },
    data : { status: DocumentStatus.APPROVED, approvedAt: now, reviewedAt: now, rejectionReason: null, revisionNotes: null },
  })

  const clearance = await recomputeOutletClearance(doc.outletId)

  // Auto-lift a compliance suspension: if this outlet was taken offline for
  // an expired CRITICAL document and every CRITICAL document is now good
  // again, put it back to ACTIVE.
  if (doc.outlet.adminStatus === "SUSPENDED_COMPLIANCE" && clearance === "CLEARED") {
    await prisma.outlet.update({
      where: { id: doc.outletId },
      // The marker only: adminSuspend* belong to the Go backend's platform
      // suspension (merchant PLAN G-1(b)).
      data : { adminStatus: "ACTIVE" },
    })
    auditService.log({
      adminUserId: SYSTEM_USER_ID,
      action     : "outlet.compliance_suspension_lifted",
      entityType : "Outlet",
      entityId   : doc.outletId,
      changes    : { before: { adminStatus: "SUSPENDED_COMPLIANCE" }, after: { adminStatus: "ACTIVE" } },
      metadata   : { triggeredBy: "outlet_document.approved", documentId },
    })
    void notifyMerchantOutletCompliance("RESOLVED", {
      outletId: doc.outletId, outletName: doc.outlet.name, merchantId: doc.outlet.merchantId,
      merchantEmail: doc.outlet.merchant.businessEmail, countryId: doc.outlet.merchant.countryId,
      documentTypeName: doc.documentType.name,
      severity: doc.documentType.complianceSeverity,
    })
  }

  serviceLog.info({ documentId, outletId: doc.outletId, actorId, clearance }, "Outlet document approved")
  auditService.log({
    adminUserId: actorId,
    action     : "outlet_document.approved",
    entityType : "OutletDocument",
    entityId   : documentId,
    changes    : { before: { status: doc.status }, after: { status: "APPROVED" } },
    metadata   : { outletId: doc.outletId },
  })

  await prisma.merchantNotification.create({
    data: {
      merchantId: doc.outlet.merchantId,
      type    : "OUTLET_DOCUMENT_APPROVED",
      title   : `Document approved for ${doc.outlet.name}`,
      message : `${doc.documentType.name} for your outlet "${doc.outlet.name}" has been approved.`,
      metadata: { outletId: doc.outletId, documentTypeId: doc.documentTypeId },
    },
  }).catch((err) => serviceLog.error({ err, documentId }, "Approve notification failed"))

  return updated
}

export async function rejectOutletDocument(
  documentId    : string,
  rejectionReason: string,
  revisionNotes  : string | undefined,
  actorId        : string,
  scope          : AdminScopeContext,
  permissions    : readonly string[],
) {
  if (!rejectionReason?.trim()) throw new ApiError(400, "A reason is required", "REASON_REQUIRED")

  const applied = await loadApplicationDoc(documentId, scope, permissions)
  if (applied) {
    if (applied.status === DocumentStatus.REJECTED) throw new ApiError(400, "Document is already rejected", "ALREADY_REJECTED")
    const at = new Date()
    return decideOutletApplicationDocument(applied, actorId, permissions, {
      status: DocumentStatus.REJECTED, approvedAt: null, rejectedAt: at, reviewedAt: at,
      rejectionReason: rejectionReason.trim(), revisionNotes: revisionNotes?.trim() || null,
    })
  }
  requireOutletKey(permissions, AdminPermissions.MERCHANTS_OUTLETS_MODERATE)

  const doc = await loadDocInScope(documentId, scope)
  if (doc.status === DocumentStatus.REJECTED) throw new ApiError(400, "Document is already rejected", "ALREADY_REJECTED")

  // A rejection can take clearance away: Go closes the outlet first, and the
  // rejection is refused if Go cannot be asked (hold-before-write).
  await holdOutletClearance(doc.outletId)

  const now = new Date()
  const updated = await prisma.outletDocument.update({
    where: { id: documentId },
    data : {
      status: DocumentStatus.REJECTED, rejectedAt: now, reviewedAt: now, approvedAt: null,
      rejectionReason: rejectionReason.trim(), revisionNotes: revisionNotes?.trim() || null,
    },
  })

  await recomputeOutletClearance(doc.outletId)

  serviceLog.warn({ documentId, outletId: doc.outletId, actorId }, "Outlet document sent back for revision")
  auditService.log({
    adminUserId: actorId,
    action     : "outlet_document.rejected",
    entityType : "OutletDocument",
    entityId   : documentId,
    changes    : { before: { status: doc.status }, after: { status: "REJECTED" } },
    metadata   : { outletId: doc.outletId, reason: rejectionReason.trim() },
  })

  await prisma.merchantNotification.create({
    data: {
      merchantId: doc.outlet.merchantId,
      type    : "OUTLET_DOCUMENT_REJECTED",
      title   : `Document needs changes — ${doc.outlet.name}`,
      message : `${doc.documentType.name} for your outlet "${doc.outlet.name}" was sent back: ${revisionNotes?.trim() || rejectionReason.trim()}`,
      metadata: { outletId: doc.outletId, documentTypeId: doc.documentTypeId },
    },
  }).catch((err) => serviceLog.error({ err, documentId }, "Reject notification failed"))

  return updated
}
