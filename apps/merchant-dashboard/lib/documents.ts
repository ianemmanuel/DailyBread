import { clientFetch } from "@/lib/api/client"
import { uploadToPresignedUrl } from "@/lib/onboarding/upload"
import type { MerchantAccountDocumentStatusRow, PresignDocumentRequest, PresignDocumentResponse, UpsertDocumentRequest } from "@repo/types/merchant-app"

/** Where an owner's documents live. Here, not beside the hooks: pages rendered on the server name them too. */
export const ACCOUNT_DOCUMENTS = "/api/account-documents"
export const outletDocuments   = (outletId: string) => `/api/outlets/${encodeURIComponent(outletId)}/documents`

/**
 * Uploads one document: a one-off address for the file, the file itself, then
 * its registration. The server reads the file for its real type and size; what
 * the browser says about it is never used.
 */
export async function uploadDocument(
  api: string, documentTypeId: string, file: File, expiryDate: string | undefined, onProgress: (percent: number) => void,
): Promise<void> {
  const { uploadUrl, uploadId } = await clientFetch<PresignDocumentResponse>(`${api}/presign`, {
    method: "POST", body: JSON.stringify({ documentTypeId, fileType: file.type, fileSize: file.size } satisfies PresignDocumentRequest),
  })
  await uploadToPresignedUrl(uploadUrl, file, onProgress)
  const body: UpsertDocumentRequest = { documentTypeId, uploadId, documentName: file.name, ...(expiryDate ? { expiryDate } : {}) }
  await clientFetch(`${api}/upsert`, { method: "POST", body: JSON.stringify(body) })
}

/** Expiry dates are calendar dates: the stated day, whatever the reader's time zone. */
export const calendarDay = (iso: string) =>
  new Date(iso).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric", timeZone: "UTC" })

/** When something takes effect: to the minute, in the reader's time zone. */
export const instant = (iso: string) =>
  new Date(iso).toLocaleString(undefined, { year: "numeric", month: "short", day: "numeric", hour: "2-digit", minute: "2-digit" })

/**
 * The document in force, and the one waiting for review or sent back. A first
 * upload has nothing in force yet, and the server then names it as the current one.
 */
export function slots(row: Pick<MerchantAccountDocumentStatusRow, "currentDocument" | "pendingDocument">) {
  const only = row.currentDocument
  if (only && !row.pendingDocument && (only.status === "PENDING" || only.status === "REJECTED")) return { inForce: null, waiting: only }
  return { inForce: row.currentDocument, waiting: row.pendingDocument }
}

/** The merchant has something to do about it (a renewal already waiting for us is not). */
export function needsAttention(row: MerchantAccountDocumentStatusRow): boolean {
  const { waiting } = slots(row)
  if (waiting?.status === "PENDING") return false
  if (row.upcomingChange && !row.upcomingChange.met) return true
  return waiting?.status === "REJECTED" || ["MISSING", "EXPIRED", "EXPIRING_SOON", "REJECTED", "INVALIDATED", "EXPIRY_MISSING"].includes(row.actionStatus)
}
