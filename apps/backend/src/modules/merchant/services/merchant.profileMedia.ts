import { ApiError } from "@/middleware/error"

/*
 * Merchant public-profile media rules. Pure — no I/O, no Prisma — so the
 * validation and the key-ownership check are unit-testable on their own, same
 * convention as merchant.payoutProof.ts's decideProofRequirement and
 * merchant.placement.ts.
 *
 * The images live in the same private R2 bucket as every document, so what is
 * stored on MerchantProfile is a storage KEY and what leaves the server is a
 * short-lived signed URL. The columns are named ...StorageKey precisely so
 * nobody renders one into an <img src> and gets a 403.
 */

/*
 * A logo and a cover, and nothing else. The photo gallery that briefly lived
 * here was removed: it advertises a physical venue, which a delivery-only
 * marketplace has no reason to publish, and for a cloud kitchen it discloses
 * something the merchant may not have intended. Uber Eats, DoorDash and Bolt
 * Food all stop at these two for the same reason.
 */
export const PROFILE_MEDIA_KINDS = ["logo", "cover"] as const
export type ProfileMediaKind = (typeof PROFILE_MEDIA_KINDS)[number]

export function isProfileMediaKind(value: unknown): value is ProfileMediaKind {
  return typeof value === "string" && (PROFILE_MEDIA_KINDS as readonly string[]).includes(value)
}

/**
 * Proves a storage key belongs to this merchant before anything is done with it.
 *
 * This is the whole security model of the discard endpoint. Without it,
 * "delete this key" is a delete-anything primitive: a merchant could pass
 * another merchant's logo key, or a payout proof, or an application document.
 * The key must match the exact prefix `generateProfileMediaKey` produces for
 * THIS merchant, with a single path segment after it and no traversal.
 */
export function assertOwnedProfileMediaKey(storageKey: unknown, merchantId: string): string {
  if (typeof storageKey !== "string" || !storageKey) {
    throw new ApiError(400, "storageKey is required", "MISSING_FIELDS")
  }
  if (storageKey.includes("..") || storageKey.includes("//")) {
    throw new ApiError(400, "Invalid storage key", "INVALID_STORAGE_KEY")
  }

  const parts = storageKey.split("/")
  const [root, kind, keyMerchantId, filename, ...rest] = parts

  if (
    root !== "profile-media" ||
    !isProfileMediaKind(kind) ||
    keyMerchantId !== merchantId ||
    !filename ||
    rest.length > 0
  ) {
    throw new ApiError(403, "That file does not belong to your profile", "FORBIDDEN")
  }

  return storageKey
}

/**
 * The keys a saved profile currently points at. Used to decide whether a
 * discard request is removing a not-yet-saved upload (safe to delete) or one
 * the live profile still renders (must not be deleted out from under it).
 */
export function currentProfileKeys(profile: {
  logoStorageKey : string | null
  coverStorageKey: string | null
} | null): Set<string> {
  if (!profile) return new Set()
  return new Set(
    [profile.logoStorageKey, profile.coverStorageKey].filter((k): k is string => !!k),
  )
}

/** A single optional key (logo / cover), or null when the merchant cleared it. */
export function normalizeSingleKey(key: unknown, merchantId: string): string | null {
  if (key === undefined || key === null || key === "") return null
  return assertOwnedProfileMediaKey(key, merchantId)
}
