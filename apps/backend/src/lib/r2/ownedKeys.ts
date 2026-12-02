import { ApiError } from "@/errors/ApiError"

/*
 * Private-bucket keys a merchant submits back after a presigned upload.
 *
 * The key generators in r2.service.ts and the ownership guard below build the
 * prefix with the SAME functions, so they cannot drift: a merchant may only
 * submit a key this server presigned for that owner and folder. Without the
 * guard, a submitted key is a read-anything primitive (the document's signed
 * view URL) and a delete-anything primitive (replacing the document deletes
 * the old object) — another merchant's payout proof or ID document included.
 */

export function merchantDocumentKeyPrefix(ownerId: string, folder: string): string {
  return `merchants/${ownerId}/documents/${folder}/`
}

export function payoutProofKeyPrefix(methodFolder: string, merchantId: string): string {
  return `payout-docs/${methodFolder}/${merchantId}/`
}

/**
 * Exact prefix, exactly one path segment after it, no traversal. A prefix
 * collision (`merchant-1` vs `merchant-1-extra`) cannot pass because every
 * prefix ends with `/`.
 */
export function assertOwnedKey(storageKey: unknown, prefix: string): string {
  if (typeof storageKey !== "string" || !storageKey) {
    throw new ApiError(400, "storageKey is required", "MISSING_FIELDS")
  }
  if (storageKey.includes("..") || storageKey.includes("//")) {
    throw new ApiError(400, "Invalid storage key", "INVALID_STORAGE_KEY")
  }
  const rest = storageKey.startsWith(prefix) ? storageKey.slice(prefix.length) : ""
  if (!rest || rest.includes("/")) {
    throw new ApiError(403, "That file does not belong to you", "FORBIDDEN")
  }
  return storageKey
}
