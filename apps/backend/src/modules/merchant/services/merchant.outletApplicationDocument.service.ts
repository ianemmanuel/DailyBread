import path from "node:path"
import { prisma, DocumentStatus } from "@repo/db"
import { ApiError } from "@/errors/ApiError"
import { R2Service } from "@/lib/r2"
import { assertOwnedKey, merchantDocumentKeyPrefix } from "@/lib/r2/ownedKeys"
import { ALLOWED_MIME_TYPES, MAX_FILE_SIZE_BYTES, getOutletDocumentRequirements } from "./merchant.document.service"
import { assertApplicationEditable, replacePlan } from "./applicationDocument.rules"

/*
 * Documents of an OUTLET APPLICATION, before its outlet exists (merchant PLAN
 * 2.5). The application is the Go backend's, which answers what is required
 * and hands the documents to the outlet on approval; only the files and their
 * rows are written here, under the application row's lock (Go's submit and
 * review take the same one). No outlet's clearance is involved.
 */
interface Application {
  id            : string
  status        : string
  cityId        : string | null
  countryId     : string
  merchantTypeId: string
  /** Owner segment of the storage key, as for an outlet's documents. */
  keyOwner      : string
}

const NOT_FOUND = () => new ApiError(404, "Application not found", "NOT_FOUND")

async function ownApplication(merchantId: string, applicationId: string): Promise<Application> {
  const a = await prisma.outletApplication.findFirst({
    where : { id: applicationId, merchantId },
    select: {
      id: true, status: true, cityId: true, countryId: true,
      merchant: { select: { merchantTypeId: true, userId: true, status: true, deletedAt: true } },
    },
  })
  if (!a || a.merchant.deletedAt) throw NOT_FOUND()
  if (a.merchant.status !== "ACTIVE") throw new ApiError(403, "Your account is not active", "ACCOUNT_INACTIVE")
  return {
    id: a.id, status: a.status, cityId: a.cityId, countryId: a.countryId,
    merchantTypeId: a.merchant.merchantTypeId, keyOwner: a.merchant.userId ?? merchantId,
  }
}

/** The document type, if this application's city asks for it. */
async function requiredType(app: Application, documentTypeId: string) {
  if (!app.cityId) throw new ApiError(409, "Choose the outlet's city first: it decides which documents apply", "CITY_REQUIRED")
  const types = await getOutletDocumentRequirements({ countryId: app.countryId, merchantTypeId: app.merchantTypeId, cityId: app.cityId })
  const type = types.find((t) => t.id === documentTypeId)
  if (!type) throw new ApiError(400, "This document type does not apply to this outlet", "DOCUMENT_TYPE_INVALID")
  return type
}

const folder = (applicationId: string, documentTypeId: string) => `outlet-application-${applicationId}-${documentTypeId}`

export async function presignOutletApplicationDocument(
  merchantId: string, applicationId: string, input: { fileName: string; mimeType: string; documentTypeId: string },
) {
  if (!ALLOWED_MIME_TYPES.includes(input.mimeType)) throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  const app = await ownApplication(merchantId, applicationId)
  assertApplicationEditable(app.status)
  await requiredType(app, input.documentTypeId)
  const extension = path.extname(input.fileName).replace(".", "")
  const storageKey = R2Service.generateStorageKey(app.keyOwner, folder(app.id, input.documentTypeId), extension)
  return { uploadUrl: await R2Service.generateUploadUrl(storageKey, input.mimeType), storageKey }
}

export interface OutletApplicationDocumentInput {
  documentTypeId : string
  storageKey     : string
  documentName?  : string
  fileSize?      : number
  mimeType?      : string
  documentNumber?: string
  issueDate?     : string
  expiryDate?    : string
}

export async function upsertOutletApplicationDocument(merchantId: string, applicationId: string, input: OutletApplicationDocumentInput) {
  if (input.mimeType && !ALLOWED_MIME_TYPES.includes(input.mimeType)) throw new ApiError(400, "Unsupported file type", "UNSUPPORTED_FILE_TYPE")
  if (typeof input.fileSize === "number" && input.fileSize > MAX_FILE_SIZE_BYTES) {
    throw new ApiError(400, "File exceeds the maximum allowed size", "FILE_TOO_LARGE")
  }
  const app = await ownApplication(merchantId, applicationId)
  const type = await requiredType(app, input.documentTypeId)
  if (type.requiresExpiry && !input.expiryDate) throw new ApiError(400, "This document requires an expiry date", "EXPIRY_REQUIRED")
  assertOwnedKey(input.storageKey, merchantDocumentKeyPrefix(app.keyOwner, folder(app.id, input.documentTypeId)))

  const { document, plan } = await prisma.$transaction(async (tx) => {
    const everSubmitted = await lockEditable(tx, app.id)
    const current = await tx.outletDocument.findFirst({
      where : { outletApplicationId: app.id, outletId: null, documentTypeId: input.documentTypeId, supersededAt: null },
      select: { id: true, storageKey: true, version: true },
    })
    const plan = replacePlan(everSubmitted, current)
    const fields = {
      storageKey    : input.storageKey,
      documentName  : input.documentName ?? null,
      fileSize      : input.fileSize ?? null,
      mimeType      : input.mimeType ?? null,
      documentNumber: input.documentNumber ?? null,
      issueDate     : input.issueDate ? new Date(input.issueDate) : null,
      expiryDate    : input.expiryDate ? new Date(input.expiryDate) : null,
      status        : DocumentStatus.PENDING,
      submittedAt   : new Date(),
    }
    if (plan.kind === "OVERWRITE") {
      const document = await tx.outletDocument.update({
        where: { id: plan.id },
        data : { ...fields, reviewedAt: null, approvedAt: null, rejectedAt: null, rejectionReason: null, revisionNotes: null },
      })
      return { document, plan }
    }
    // The old version leaves first: one current document per type (partial
    // unique OutletDocument_outletApplicationId_documentTypeId_current_key).
    if (plan.kind === "SUPERSEDE") {
      await tx.outletDocument.update({ where: { id: plan.id }, data: { status: DocumentStatus.SUPERSEDED, supersededAt: new Date() } })
    }
    const document = await tx.outletDocument.create({
      data: {
        ...fields, outletApplicationId: app.id, documentTypeId: input.documentTypeId,
        ...(plan.kind === "SUPERSEDE" ? { version: plan.version } : {}),
      },
    })
    if (plan.kind === "SUPERSEDE") await tx.outletDocument.update({ where: { id: plan.id }, data: { supersededBy: document.id } })
    return { document, plan }
  })
  if (plan.kind === "OVERWRITE" && plan.discardKey !== input.storageKey) await discard(plan.discardKey)

  return { id: document.id, documentTypeId: document.documentTypeId, status: document.status, version: document.version, replaced: plan.kind !== "CREATE" }
}

export async function deleteOutletApplicationDocument(merchantId: string, applicationId: string, documentId: string): Promise<void> {
  const app = await ownApplication(merchantId, applicationId)
  const key = await prisma.$transaction(async (tx) => {
    const everSubmitted = await lockEditable(tx, app.id)
    const doc = await tx.outletDocument.findFirst({
      where : { id: documentId, outletApplicationId: app.id, outletId: null, supersededAt: null },
      select: { storageKey: true },
    })
    if (!doc) throw new ApiError(404, "Document not found", "DOCUMENT_NOT_FOUND")
    if (everSubmitted) {
      await tx.outletDocument.update({ where: { id: documentId }, data: { status: DocumentStatus.WITHDRAWN, supersededAt: new Date() } })
      return null
    }
    await tx.outletDocument.delete({ where: { id: documentId } })
    return doc.storageKey
  })
  if (key) await discard(key)
}

export async function getOutletApplicationDocumentUrl(merchantId: string, applicationId: string, documentId: string) {
  const app = await prisma.outletApplication.findFirst({ where: { id: applicationId, merchantId }, select: { outletId: true } })
  if (!app) throw NOT_FOUND()
  // A reassessment also shows its outlet's own current documents.
  const doc = await prisma.outletDocument.findFirst({
    where : { id: documentId, OR: [{ outletApplicationId: applicationId }, ...(app.outletId ? [{ outletId: app.outletId }] : [])] },
    select: { storageKey: true },
  })
  if (!doc) throw new ApiError(404, "Document not found", "DOCUMENT_NOT_FOUND")
  return { url: await R2Service.generateViewUrl(doc.storageKey) }
}

type Tx = Parameters<Parameters<typeof prisma.$transaction>[0]>[0]

/** Locks the application, refuses unless it may be edited, and says whether it was ever submitted. */
async function lockEditable(tx: Tx, applicationId: string): Promise<boolean> {
  const [row] = await tx.$queryRaw<{ status: string; submittedAt: Date | null }[]>`
    SELECT "status"::text AS "status", "submittedAt" FROM "OutletApplication" WHERE "id" = ${applicationId} FOR UPDATE`
  if (!row) throw NOT_FOUND()
  assertApplicationEditable(row.status)
  return row.submittedAt !== null
}

const discard = (key: string) => R2Service.deleteObject(key).catch(() => { /* best effort: an orphan, not a failure */ })
