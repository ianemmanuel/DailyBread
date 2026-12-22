import { prisma, type Prisma } from "@repo/db"
import { AdminPermissions } from "@repo/types/enums"
import { ApiError } from "@/errors/ApiError"

/*
 * Deciding one document of an application under review. The review is the Go
 * backend's (merchant PLAN 2.2); its document decisions are still Express's, so
 * they obey the same custody: the application is UNDER_REVIEW, and the actor
 * holds its case and may review. The application row is locked, as every Go
 * review action locks it, so a document cannot change under an approval.
 */
interface Target { kind: "merchant" | "outlet"; applicationId: string; documentId: string }

export interface DocumentCase {
  status            : string
  assignedReviewerId: string | null
}

export function assertDocumentDecidable(c: DocumentCase | undefined, actorId: string, mayReview: boolean): void {
  if (!mayReview) throw new ApiError(403, "You do not have permission to perform this action", "FORBIDDEN")
  if (!c) throw new ApiError(404, "Document not found", "NOT_FOUND")
  if (c.status !== "UNDER_REVIEW") {
    throw new ApiError(409, "Documents can only be decided while the application is under review", "APPLICATION_NOT_UNDER_REVIEW")
  }
  if (!c.assignedReviewerId) throw new ApiError(403, "Claim this application before you act on it", "NOT_CLAIMED")
  if (c.assignedReviewerId !== actorId) throw new ApiError(403, "This application is assigned to another reviewer", "NOT_ASSIGNED_REVIEWER")
}

export async function decideApplicationDocument<T>(
  t          : Target,
  actorId    : string,
  permissions: readonly string[],
  write      : (tx: Prisma.TransactionClient) => Promise<T>,
): Promise<T> {
  const review = t.kind === "merchant"
    ? AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW
    : AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW
  return prisma.$transaction(async (tx) => {
    // The lock first, then the case in its own statement: a query that waited
    // for the lock would otherwise answer from before it was granted.
    if (t.kind === "merchant") await tx.$queryRaw`SELECT 1 FROM "MerchantApplication" WHERE "id" = ${t.applicationId} FOR UPDATE`
    else await tx.$queryRaw`SELECT 1 FROM "OutletApplication" WHERE "id" = ${t.applicationId} FOR UPDATE`
    const rows = t.kind === "merchant"
      ? await tx.$queryRaw<DocumentCase[]>`
          SELECT a."status"::text AS "status", c."assignedReviewerId"
          FROM "MerchantApplication" a JOIN "ReviewCase" c ON c."merchantApplicationId" = a."id"
          WHERE a."id" = ${t.applicationId}`
      : await tx.$queryRaw<DocumentCase[]>`
          SELECT a."status"::text AS "status", c."assignedReviewerId"
          FROM "OutletApplication" a JOIN "ReviewCase" c ON c."outletApplicationId" = a."id"
          WHERE a."id" = ${t.applicationId}`
    assertDocumentDecidable(rows[0], actorId, permissions.includes(review))

    // Only the current document: a replaced one is history.
    const where = { id: t.documentId, supersededAt: null }
    const current = t.kind === "merchant" ? await tx.merchantDocument.count({ where }) : await tx.outletDocument.count({ where })
    if (current === 0) throw new ApiError(409, "This document has been replaced by a newer one", "DOCUMENT_SUPERSEDED")
    return write(tx)
  })
}
