import { ApiError } from "@/middleware/error"

/*
 * Staged uploads: who owns a key. Pure: no I/O, no Prisma.
 *
 * What is left here serves menu logos (menus.rules.ts); a dish's photographs
 * are the Go backend's. The browser PUTs to
 *
 *   meal-uploads/<merchantId>/<uuid>.<ext>   PRIVATE staging, never attached as
 *                                            is; an R2 lifecycle rule expires
 *                                            anything left here.
 *
 * The merchant segment is load-bearing: it is what lets the backend prove a key
 * belongs to the caller before it processes, attaches or deletes anything.
 */

export const mealUploadPrefix = (merchantId: string) => `meal-uploads/${merchantId}`

/**
 * Proves a key is one of THIS merchant's staged uploads.
 *
 * Load-bearing for the same reason as every owned-key guard here: without it,
 * "process / discard this key" is a read- or delete-anything primitive and a
 * merchant could pass another merchant's upload, a payout proof or an application
 * document. The exact prefix, exactly one segment after it, no traversal, and
 * no prefix collision (`merchant-1` must not match `merchant-1-extra`).
 */
export function assertOwnedStagedKey(storageKey: unknown, merchantId: string): string {
  if (typeof storageKey !== "string" || !storageKey) {
    throw new ApiError(400, "storageKey is required", "MISSING_FIELDS")
  }
  if (storageKey.includes("..") || storageKey.includes("//")) {
    throw new ApiError(400, "Invalid storage key", "INVALID_STORAGE_KEY")
  }

  const expected = `${mealUploadPrefix(merchantId)}/`
  const rest = storageKey.startsWith(expected) ? storageKey.slice(expected.length) : ""
  if (!rest || rest.includes("/")) {
    throw new ApiError(403, "That image does not belong to you", "FORBIDDEN")
  }
  return storageKey
}
