import {
  prisma,
  MerchantApplicationStatus,
  DocumentStatus,
  Prisma,
  SYSTEM_USER_ID,
  type MerchantUser,
  type MerchantApplication
} from "@repo/db"
import { auditService } from "@/services/audit"
import { R2Service } from "@/lib/r2"
import { ApiError } from "@/errors/ApiError"
import { 
  getRequirementsWithStatus, 
  getUploadProgress, 
  assertDocumentsReadyForSubmission 
} from "./merchant.document.service"
import { 
  ensureApplicationEditable, 
  ensureScopeChangeAllowed 
} from "./merchant.application.guards"
import {
  type CreateApplicationInput,
  type UpdateApplicationInput,
  REQUIRED_APPLICATION_FIELDS,
} from "../schemas/merchant.application.schema"

/*
 * Reviewer ownership (assignedReviewerId/reviewedById) is an internal
 * admin-side accountability mechanism — see admin.merchant.service.ts's
 * claimApplication/reassignApplication. The merchant who owns this
 * application has no use for another admin's internal id and should
 * never see it, so every merchant-facing read of the full application
 * strips these two fields before returning.
 */
function omitInternalReviewerFields<T extends { assignedReviewerId: string | null; reviewedById: string | null }>(
  application: T,
) {
  const { assignedReviewerId, reviewedById, ...merchantSafe } = application
  return merchantSafe
}

//* Full, richly-included application — for the GET endpoint only.
export async function getApplication(merchantUserId: string) {
  const application = await prisma.merchantApplication.findFirst({
    where  : { userId: merchantUserId },
    include: {
      country   : true,
      merchantType: true,
      documents : {
        where  : { status: { not: DocumentStatus.WITHDRAWN } },
        orderBy: { createdAt: "desc" },
      },
    },
  })

  if (!application) throw new ApiError(404, "No application found", "MERCHANT_APPLICATION_NOT_FOUND")

  return omitInternalReviewerFields(application)
}

/*
  *Idempotent by design: a unique-constraint hit on userId means the
  * merchant already has an application, so we hand that back instead
  *of erroring. The one endpoint that can't use getMerchantApplication,
  * since no application exists yet.
*/
export async function createApplication(merchantUser: MerchantUser, input: CreateApplicationInput) {
  try {
    const application = await prisma.merchantApplication.create({
      data: {
        userId         : merchantUser.id,
        countryId      : input.countryId,
        merchantTypeId   : input.merchantTypeId,
        otherMerchantType: input.otherMerchantType,
        status         : MerchantApplicationStatus.DRAFT,
      },
    })

    return { application, created: true as const }
  } catch (err) {
    if (err instanceof Prisma.PrismaClientKnownRequestError && err.code === "P2002") {
      const existing = await prisma.merchantApplication.findUnique({ where: { userId: merchantUser.id } })
      if (existing) return { application: existing, created: false as const }
    }
    throw err
  }
}

/* 
  * Partial update — used by every form page. `application` is
  * already resolved and ownership-checked by getMerchantApplication at
  * the controller layer. Editing a NEEDS_REVISION application moves
  * it back to DRAFT and clears the prior review notes.
*/
export async function updateApplication(
  application: MerchantApplication,
  input      : UpdateApplicationInput,
){
  ensureApplicationEditable(application.status)

  const wasNeedsRevision = application.status === MerchantApplicationStatus.NEEDS_REVISION

  const updated = await prisma.merchantApplication.update({
    where: { id: application.id },
    data : {
      ...input,
      status: wasNeedsRevision ? MerchantApplicationStatus.DRAFT : application.status,
      ...(wasNeedsRevision && {
        rejectionReason: null,
        revisionNotes  : null,
        reasonCode     : null,
        reviewedAt     : null,
      }),
    },
  })

  return updated
}

/*
  * Deliberately separate from updateMyApplication: changing country/
  * merchant type invalidates already-uploaded documents, so this
  * should never happen as a side effect of an ordinary field save —
  * and per ensureScopeChangeAllowed, only while still DRAFT.
*/
export async function changeApplicationScope(
  application: MerchantApplication,
  input      : CreateApplicationInput,
) {
  ensureScopeChangeAllowed(application.status)
  const scopeChanged = application.countryId !== input.countryId || application.merchantTypeId !== input.merchantTypeId

  if (scopeChanged) {
    await clearApplicationDocuments(application.id)
  }

  const updated = await prisma.merchantApplication.update({
    where: { id: application.id },
    data : {
      countryId      : input.countryId,
      merchantTypeId   : input.merchantTypeId,
      otherMerchantType: input.otherMerchantType,
    },
  })

  return { application: updated, documentsCleared: scopeChanged }
}

async function clearApplicationDocuments(applicationId: string) {
  const docsToDelete = await prisma.merchantDocument.findMany({
    where: { applicationId, status: { not: DocumentStatus.WITHDRAWN } },
  })

  //? Best-effort storage cleanup — one bad R2 object shouldn't block the rest
  await Promise.allSettled(docsToDelete.map((doc) => R2Service.deleteObject(doc.storageKey)))
  await prisma.merchantDocument.deleteMany({ where: { applicationId } })
}

/*
  * applicationId here always comes from an already ownership-checked
  * application (via getMerchantApplication) — re-fetched with the
  * richer include set that getMyApplication intentionally doesn't carry.
*/
export async function previewApplication(applicationId: string) {
  const application = await prisma.merchantApplication.findUniqueOrThrow({
    where  : { id: applicationId },
    include: {
      country   : true,
      merchantType: true,
      documents : {
        where  : { supersededAt: null, status: { not: DocumentStatus.WITHDRAWN } },
        include: { documentType: true },
      },
    },
  })

  const [requirements, progress] = await Promise.all([
    getRequirementsWithStatus(application),
    getUploadProgress(application),
  ])

  const missingRequired = requirements.filter((r) => r.isRequired && !r.uploaded).map((r) => r.documentTypeId)
  const missingFields   = getMissingFields(application)

  const canSubmit =
    progress.percentage === 100 &&
    missingFields.length === 0 &&
    (application.status === MerchantApplicationStatus.DRAFT || application.status === MerchantApplicationStatus.NEEDS_REVISION)

  return {
    application: omitInternalReviewerFields(application),
    requirements,
    progress,
    missingRequired,
    missingFields,
    canSubmit,
  }
}

//* Completeness is checked against the persisted row here

export async function submitApplication(
  merchantUser : MerchantUser,
  application: MerchantApplication,
  // Roadmap Phase 2 (CLAUDE.md) — optional until the merchant-dashboard
  // client actually sends it; not enforced as a required field yet.
  termsVersion?: string,
) {
  ensureApplicationEditable(application.status)

  const missingFields = getMissingFields(application)
  if (missingFields.length > 0) {
    throw new ApiError(
      400,
      "Please complete all required fields before submitting",
      "APPLICATION_INCOMPLETE",
      missingFields.map((field) => ({ field, message: "Required" })),
    )
  }

  // Replaces a bare "progress < 100%" check with a message that
  // actually names the missing documents.
  await assertDocumentsReadyForSubmission(application)

  // Only a *resubmission* is a revision — the merchant's very first
  // submit isn't one.
  const wasNeedsRevision = application.status === MerchantApplicationStatus.NEEDS_REVISION

  const updated = await prisma.merchantApplication.update({
    where: { id: application.id },
    data : {
      status     : MerchantApplicationStatus.SUBMITTED,
      submittedAt: new Date(),
      ...(wasNeedsRevision && { revisionCount: { increment: 1 } }),
      // Only set on a genuine first-time acceptance — a resubmission after
      // NEEDS_REVISION shouldn't silently overwrite an earlier accepted
      // version/timestamp with "now" if the client didn't actually re-ask.
      ...(termsVersion && !application.termsAcceptedAt ? { termsVersion, termsAcceptedAt: new Date() } : {}),
    },
  })

  // Only a genuine resubmission after NEEDS_REVISION, not the merchant's
  // first submit. Ownership (assignedReviewerId/assignedAt) is
  // deliberately untouched by this update — the application returns to
  // the same reviewer, per the reviewer-continuity requirement.
  if (wasNeedsRevision) {
    auditService.log({
      adminUserId: SYSTEM_USER_ID,
      action     : "merchant_application.resubmitted",
      entityType : "MerchantApplication",
      entityId   : application.id,
      changes    : { before: { status: "NEEDS_REVISION" }, after: { status: "SUBMITTED" } },
      metadata   : { merchantUserId: merchantUser.id, assignedReviewerId: application.assignedReviewerId ?? null },
    })
  }

  return updated
}

function getMissingFields(application: MerchantApplication) {
  return REQUIRED_APPLICATION_FIELDS.filter((field) => !application[field])
}