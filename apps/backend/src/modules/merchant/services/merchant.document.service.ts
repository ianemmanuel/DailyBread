import { prisma, DocumentTypeStatus, DocumentStatus } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import path from "node:path"
import { R2Service } from "@/lib/r2"
import { assertOwnedKey, merchantDocumentKeyPrefix } from "@/lib/r2/ownedKeys"
import { assertApplicationEditable, assertExpiryGiven, replacePlan } from "./applicationDocument.rules"
import type { MerchantApplication, MerchantApplicationStatus } from "@repo/db"

//* Shared with merchant.payoutProof.ts — one allow-list for every merchant upload.
export const ALLOWED_MIME_TYPES = ["application/pdf", "image/jpeg", "image/png", "image/webp"]
export const MAX_FILE_SIZE_BYTES = 10 * 1024 * 1024 // 10MB — adjust to your actual requirement docs

interface PresignInput {
  fileName      : string
  mimeType      : string
  documentTypeId: string
}


interface UpsertDocumentInput {
  documentTypeId : string
  storageKey     : string
  documentName?  : string
  fileSize?      : number
  mimeType?      : string
  documentNumber?: string
  issueDate?     : string | Date
  expiryDate?    : string | Date
}


/*
 * Requirements + progress — what documents an application needs and
 * how far along it is. Fully independent of how a file actually gets
 * into R2, so this half of the old MerchantDocumentService/
 * DocumentRequirementService split converts cleanly to flat exports
 * now. presignUpload/upsertDocument stay where they are pending the
 * upload-mechanism decision (see chat).
*/

/*
 * A document with NO DocumentTypeMerchantType links applies to every merchant
 * type in its country by default — an admin only needs to link specific
 * merchant types when a document should be RESTRICTED to just those (e.g.
 * a baking certificate only for bakeries). Linking is an allowlist, not
 * an opt-in requirement.
 */
export async function getAllowedDocumentTypes(application: {
  countryId   : string
  merchantTypeId: string
}) {
  return prisma.documentTypeConfig.findMany({
    where: {
      countryId: application.countryId,
      scope    : "MERCHANT",
      status   : DocumentTypeStatus.ACTIVE,
      OR: [
        { merchantTypeConfigs: { none: {} } },
        { merchantTypeConfigs: { some: { merchantTypeId: application.merchantTypeId } } },
      ],
    },
    include: {
      merchantTypeConfigs: {
        where : { merchantTypeId: application.merchantTypeId },
        select: { isRequired: true },
      },
    },
  })
}

/*
 * OUTLET-scoped requirement resolution — the per-physical-location
 * counterpart to getAllowedDocumentTypes (which is MERCHANT scope only). Same
 * merchant-type allowlist rule ("no DocumentTypeMerchantType links = applies to
 * every merchant type"). An OUTLET-scoped type may optionally be pinned to one
 * city (cityId) — a type with cityId set only applies to outlets in that
 * city. CITY-scoped types are a different mechanism (once-per-merchant-per-city
 * via OutletDocumentInheritance) and are deliberately NOT included here.
 */
export async function getOutletDocumentRequirements(outlet: {
  countryId   : string
  merchantTypeId: string
  cityId      : string
}) {
  return prisma.documentTypeConfig.findMany({
    where: {
      countryId: outlet.countryId,
      scope    : "OUTLET",
      status   : DocumentTypeStatus.ACTIVE,
      AND: [
        { OR: [{ cityId: null }, { cityId: outlet.cityId }] },
        {
          OR: [
            { merchantTypeConfigs: { none: {} } },
            { merchantTypeConfigs: { some: { merchantTypeId: outlet.merchantTypeId } } },
          ],
        },
      ],
    },
    include: {
      merchantTypeConfigs: {
        where : { merchantTypeId: outlet.merchantTypeId },
        select: { isRequired: true },
      },
    },
  })
}

export async function assertDocumentTypeAllowed(
  application: { id: string; countryId: string; merchantTypeId: string },
  documentTypeId: string,
) {
  const allowed = await getAllowedDocumentTypes(application)
  const match   = allowed.find((type) => type.id === documentTypeId)

  if (!match) {
    throw new ApiError(400, "Invalid document type for this application", "DOCUMENT_TYPE_INVALID")
  }
  return match
}

export async function getRequirementsWithStatus(application: {
  id          : string
  countryId   : string
  merchantTypeId: string
}) {
  const [allowedTypes, uploadedDocs] = await Promise.all([
    getAllowedDocumentTypes(application),
    prisma.merchantDocument.findMany({
      where: {
        applicationId: application.id,
        supersededAt : null,
        status       : { in: [DocumentStatus.PENDING, DocumentStatus.APPROVED] },
      },
    }),
  ])

  const uploadedMap = new Map(uploadedDocs.map((doc) => [doc.documentTypeId, doc]))

  return allowedTypes.map((type) => {
    const config   = type.merchantTypeConfigs[0]
    const uploaded = uploadedMap.get(type.id)

    return {
      documentTypeId  : type.id,
      name            : type.name,
      // No merchant-type-specific override (applies to all) falls back to
      // the document's own isRequired — see getAllowedDocumentTypes.
      isRequired      : config?.isRequired ?? type.isRequired,
      uploaded        : !!uploaded,
      uploadedDocument: uploaded ?? null,
    }
  })
}

export async function getUploadProgress(application: {
  id          : string
  countryId   : string
  merchantTypeId: string
}) {
  const requirements     = await getRequirementsWithStatus(application)
  const required         = requirements.filter((r) => r.isRequired)
  const uploadedRequired = required.filter((r) => r.uploaded)

  return {
    requiredTotal   : required.length,
    uploadedRequired: uploadedRequired.length,
    uploadedTotal   : requirements.filter((r) => r.uploaded).length,
    isComplete      : uploadedRequired.length === required.length,
    percentage:
      required.length === 0
        ? 100
        : Math.round((uploadedRequired.length / required.length) * 100),
  }
}

export async function presignDocumentUpload(
  merchantUserId: string,
  application : { id: string; countryId: string; merchantTypeId: string; status: MerchantApplicationStatus },
  input       : PresignInput,
) {
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType)) {
    throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  }

  assertApplicationEditable(application.status)
  await assertDocumentTypeAllowed(application, input.documentTypeId)

  const extension  = path.extname(input.fileName).replace(".", "")
  // Keyed by merchantUserId, not applicationId — the document outlives
  // the application once approved and transferred to MerchantAccount,
  // so the storage path shouldn't reference something ephemeral.
  const storageKey = R2Service.generateStorageKey(merchantUserId, input.documentTypeId, extension)
  const uploadUrl  = await R2Service.generateUploadUrl(storageKey, input.mimeType)

  return { uploadUrl, storageKey }
}

/*
 * Confirms an upload, or replaces the application's document of that type
 * (applicationDocument.rules decides how). The application row is locked and
 * its status read again under the lock, so nothing changes once the Go
 * backend, which locks the same row, has taken a submission.
 */
export async function upsertMerchantDocument(application: MerchantApplication, input: UpsertDocumentInput) {
  if (input.mimeType && !ALLOWED_MIME_TYPES.includes(input.mimeType)) {
    throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  }
  if (typeof input.fileSize === "number" && input.fileSize > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, "File exceeds the maximum allowed size", "FILE_TOO_LARGE")
  }

  assertApplicationEditable(application.status)
  assertExpiryGiven(await assertDocumentTypeAllowed(application, input.documentTypeId), input.expiryDate)
  // Only a key presigned for this applicant and type — before the old object is deleted below.
  if (!application.userId) throw new ApiError(404, "Application not found", "NOT_FOUND")
  assertOwnedKey(input.storageKey, merchantDocumentKeyPrefix(application.userId, input.documentTypeId))

  const { document, plan } = await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string; submittedAt: Date | null }[]>`
      SELECT "status"::text AS "status", "submittedAt" FROM "MerchantApplication" WHERE "id" = ${application.id} FOR UPDATE`
    if (!row) throw new ApiError(404, "Application not found", "NOT_FOUND")
    assertApplicationEditable(row.status)

    const current = await tx.merchantDocument.findFirst({
      where : { applicationId: application.id, documentTypeId: input.documentTypeId, supersededAt: null, status: { not: DocumentStatus.WITHDRAWN } },
      select: { id: true, storageKey: true, version: true },
    })
    const plan = replacePlan(row.submittedAt !== null, current)
    const fields = {
      storageKey    : input.storageKey,
      documentName  : input.documentName,
      fileSize      : input.fileSize,
      mimeType      : input.mimeType,
      documentNumber: input.documentNumber,
      issueDate     : input.issueDate,
      expiryDate    : input.expiryDate,
      status        : DocumentStatus.PENDING,
    }
    if (plan.kind === "OVERWRITE") {
      const document = await tx.merchantDocument.update({
        where: { id: plan.id },
        data : { ...fields, reviewedAt: null, approvedAt: null, rejectedAt: null, rejectionReason: null, revisionNotes: null },
      })
      return { document, plan }
    }
    const document = await tx.merchantDocument.create({
      data: {
        ...fields, applicationId: application.id, documentTypeId: input.documentTypeId,
        ...(plan.kind === "SUPERSEDE" ? { version: plan.version } : {}),
      },
    })
    if (plan.kind === "SUPERSEDE") {
      await tx.merchantDocument.update({
        where: { id: plan.id },
        data : { status: DocumentStatus.SUPERSEDED, supersededAt: new Date(), supersededBy: document.id },
      })
    }
    return { document, plan }
  })
  // Only after the commit, and only a file no submission has named.
  if (plan.kind === "OVERWRITE" && plan.discardKey !== input.storageKey) {
    await R2Service.deleteObject(plan.discardKey).catch(() => { /* best effort: an orphan, not a failed upload */ })
  }

  const progress = await getUploadProgress(application)

  return { document, progress, replaced: plan.kind !== "CREATE" }
}

/** Combined requirements + progress for the document checklist UI. */
export async function getDocumentRequirementsSummary(application: {
  id          : string
  status      : MerchantApplicationStatus
  countryId   : string
  merchantTypeId: string
}) {
  const [requirements, progress] = await Promise.all([
    getRequirementsWithStatus(application),
    getUploadProgress(application),
  ])

  return {
    application: {
      id          : application.id,
      status      : application.status,
      countryId   : application.countryId,
      merchantTypeId: application.merchantTypeId,
    },
    requirements,
    progress,
  }
}

export async function deleteMerchantDocument(merchantUserId: string, documentId: string) {
  const document = await prisma.merchantDocument.findUnique({
    where  : { id: documentId },
    include: { application: true },
  })

  if (!document || !document.application) {
    throw new ApiError(404, "Document not found", "DOCUMENT_NOT_FOUND")
  }
  if (document.application.userId !== merchantUserId) {
    throw new ApiError(403, "Unauthorized", "FORBIDDEN")
  }

  const applicationId = document.application.id
  const discard = await prisma.$transaction(async (tx) => {
    const [row] = await tx.$queryRaw<{ status: string; submittedAt: Date | null }[]>`
      SELECT "status"::text AS "status", "submittedAt" FROM "MerchantApplication" WHERE "id" = ${applicationId} FOR UPDATE`
    if (!row) throw new ApiError(404, "Document not found", "DOCUMENT_NOT_FOUND")
    assertApplicationEditable(row.status)
    if (row.submittedAt === null) {
      await tx.merchantDocument.deleteMany({ where: { id: documentId } })
      return true
    }
    // A submission names this file: it is withdrawn, not destroyed.
    await tx.merchantDocument.updateMany({
      where: { id: documentId, supersededAt: null },
      data : { status: DocumentStatus.WITHDRAWN, supersededAt: new Date() },
    })
    return false
  })
  if (discard) await R2Service.deleteObject(document.storageKey).catch(() => { /* best effort */ })

  return getUploadProgress(document.application)
}

/*
 * Shared by both application-time documents (applicationId set) and
 * account-level ones (merchantId set — see merchant.accountDocument.service.ts)
 * — same preview endpoint, ownership just resolves through whichever
 * parent the document actually has.
 */
export async function getMerchantDocumentViewUrl(merchantUserId: string, documentId: string) {
  const document = await prisma.merchantDocument.findUnique({
    where  : { id: documentId },
    include: { application: { select: { userId: true } }, merchant: { select: { userId: true } } },
  })

  if (!document || (!document.application && !document.merchant)) {
    throw new ApiError(404, "Document not found", "DOCUMENT_NOT_FOUND")
  }
  const owns = document.application?.userId === merchantUserId || document.merchant?.userId === merchantUserId
  if (!owns) {
    throw new ApiError(403, "Unauthorized", "FORBIDDEN")
  }

  return R2Service.generateViewUrl(document.storageKey)
}