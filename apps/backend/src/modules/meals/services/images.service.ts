import { ApiError } from "@/errors/ApiError"
import { logger } from "@/lib/pino/logger"
import { R2Service } from "@/lib/r2/r2.service"
import { publicMediaStorage } from "@/lib/storage/publicMedia.storage"
import { buildOriginalKey, processPublicBoundedImage } from "@/lib/images/publicImage"
import { MENU_LOGO_SPEC, type BoundedImageSpec } from "@/lib/images/transform"
import { MAX_IMAGE_SIZE_BYTES, resolveImageExtension } from "@/lib/images/uploadType"
import { assertOwnedStagedKey, mealUploadPrefix } from "../lib/images.rules"
import { MENU_PUBLIC_PREFIX, menuOriginalKeyForStaged } from "../lib/menus.rules"

/*
 * Menu logos: turning a staged upload into a saved image, and back into
 * nothing when it is replaced. Also how any reader is given a dish's
 * photograph; the photographs themselves are the Go backend's to write.
 *
 * The ORDER is the design, because processing is external I/O and must never
 * sit inside a database transaction:
 *
 *   1. publishStagedImages   — before the transaction. Each staged upload is
 *                              size-checked, decoded, re-encoded and published,
 *                              and its original copied to the permanent prefix.
 *                              Any failure unwinds what THIS call published and
 *                              the save is refused with nothing changed.
 *   2. the row               — inside the caller's transaction.
 *   3. after commit           — a replaced image's objects and the consumed
 *                              staging upload are deleted, best-effort. A
 *                              failure there leaves an orphan, never a broken menu.
 *   If the transaction itself fails, discardPublished undoes step 1.
 *
 * No distributed rollback: an occasional orphan object is the accepted cost,
 * and the staging prefix expires on its own (an R2 lifecycle rule).
 */

const imageLog = logger.child({ module: "meal-images" })

/** Processed images per request at a time: bounded so six photos cannot pin
 *  six sharp decodes of up to 40MP each at once. */
const PROCESS_CONCURRENCY = 2

export interface PublishedImage {
  stagedKey  : string
  position   : number
  originalKey: string
  imageKey   : string
  width      : number
  height     : number
  blurDataUrl: string
}

/** Reasons the upload ITSELF is unacceptable — the staged object is useless
 *  and is removed at once rather than left for the lifecycle rule. */
const REJECTED_UPLOAD_CODES = new Set([
  "FILE_TOO_LARGE", "UNSUPPORTED_MEDIA_TYPE", "IMAGE_TOO_SMALL", "IMAGE_TOO_LARGE", "EMPTY_FILE",
])

/** Where an image this pipeline publishes goes, how big its public master is,
 *  and where the private original is kept. */
export interface ImageProfile {
  publicPrefix  : string
  spec          : BoundedImageSpec
  originalKeyFor: (stagedKey: string, merchantId: string) => string
}

export const MENU_LOGO_PROFILE: ImageProfile = {
  publicPrefix  : MENU_PUBLIC_PREFIX,
  spec          : MENU_LOGO_SPEC,
  originalKeyFor: menuOriginalKeyForStaged,
}

async function publishOne(
  merchantId : string,
  stagedKey: string,
  position : number,
  profile  : ImageProfile,
): Promise<PublishedImage> {
  let processed
  try {
    processed = await processPublicBoundedImage({
      sourceKey   : stagedKey,
      sourcePrefix: mealUploadPrefix(merchantId),
      publicPrefix: profile.publicPrefix,
      spec        : profile.spec,
      maxBytes    : MAX_IMAGE_SIZE_BYTES,
    })
  } catch (err) {
    if (err instanceof ApiError && err.code && REJECTED_UPLOAD_CODES.has(err.code)) {
      await R2Service.deleteObject(stagedKey).catch(() => undefined)
    }
    throw err
  }

  // The original is kept (privately) so a future master size or crop can be
  // produced without asking the merchant again. A server-side copy: the bytes
  // never leave R2.
  const originalKey = profile.originalKeyFor(stagedKey, merchantId)
  try {
    await R2Service.copyObject(stagedKey, originalKey)
  } catch (err) {
    await publicMediaStorage.delete(processed.imageKey).catch(() => undefined)
    throw err
  }

  return { stagedKey, position, originalKey, ...processed }
}

/** Step 1. All or nothing: if any image fails, every image this call already
 *  published is removed before the error is rethrown. */
export async function publishStagedImages(
  merchantId: string,
  staged  : ReadonlyArray<{ stagedKey: string; position: number }>,
  profile : ImageProfile,
): Promise<PublishedImage[]> {
  const published: PublishedImage[] = []
  for (let i = 0; i < staged.length; i += PROCESS_CONCURRENCY) {
    const batch = staged.slice(i, i + PROCESS_CONCURRENCY)
    const results = await Promise.allSettled(batch.map((s) => publishOne(merchantId, s.stagedKey, s.position, profile)))
    for (const r of results) if (r.status === "fulfilled") published.push(r.value)
    const failed = results.find((r): r is PromiseRejectedResult => r.status === "rejected")
    if (failed) {
      await discardPublished(published)
      throw failed.reason
    }
  }
  return published
}

/** Undo step 1 when the database write that would have referenced these
 *  images did not happen. Best-effort. */
export async function discardPublished(published: readonly PublishedImage[]): Promise<void> {
  await deleteImageObjects(published)
}

/** Deletes an image's two permanent objects. Best-effort: a failure leaves an
 *  orphan for later cleanup and never fails a save that already committed. */
export async function deleteImageObjects(
  images: ReadonlyArray<{ originalKey: string; imageKey: string }>,
): Promise<void> {
  await Promise.all(images.flatMap((image) => [
    publicMediaStorage.delete(image.imageKey).catch((err) =>
      imageLog.warn({ err, key: image.imageKey }, "Failed to delete a meal image master")),
    R2Service.deleteObject(image.originalKey).catch((err) =>
      imageLog.warn({ err, key: image.originalKey }, "Failed to delete a meal image original")),
  ]))
}

/** Staging uploads a save has consumed. Best-effort — the lifecycle rule on
 *  the staging prefix removes anything this misses. */
export async function clearStaged(published: readonly PublishedImage[]): Promise<void> {
  await Promise.all(published.map((p) =>
    R2Service.deleteObject(p.stagedKey).catch((err) =>
      imageLog.warn({ err, key: p.stagedKey }, "Failed to clear a consumed meal upload"))))
}

// ─── The upload itself ───────────────────────────────────────────────────────

/**
 * A signed URL the browser PUTs a menu logo to.
 *
 * The declared type and size are an early guard only: the object the browser
 * actually stores is size-checked and decoded when the menu is saved. Uploads
 * land in STAGING, which an R2 lifecycle rule expires if they are never used.
 */
export async function presignMenuImage(merchantId: string, input: { contentType?: unknown; fileSize?: unknown }) {
  if (typeof input.contentType !== "string") {
    throw new ApiError(400, "contentType is required", "MISSING_FIELDS")
  }
  const extension  = resolveImageExtension(input.contentType, Number(input.fileSize))
  const storageKey = buildOriginalKey(mealUploadPrefix(merchantId), extension)
  const uploadUrl  = await R2Service.generateUploadUrl(storageKey, input.contentType)
  return { storageKey, uploadUrl }
}

/** Removes a STAGED upload the merchant discarded before saving. A saved logo
 *  is managed through its menu, never as a loose key. */
export async function discardMenuImage(merchantId: string, storageKey: unknown) {
  const key = assertOwnedStagedKey(storageKey, merchantId)
  await R2Service.deleteObject(key).catch((err) => {
    imageLog.warn({ err, key }, "Failed to delete a discarded menu upload")
  })
  return { discarded: true }
}

// ─── Reading ─────────────────────────────────────────────────────────────────

/** The select every reader uses: the master and what it needs to render. */
export const IMAGE_SELECT = {
  orderBy: { position: "asc" },
  select : { originalKey: true, imageKey: true, width: true, height: true, blurDataUrl: true },
} as const

export interface MealImageView {
  url        : string
  width      : number
  height     : number
  blurDataUrl: string
}

let warnedUnconfigured = false

/**
 * The public, stable URL for a master — never a signed one. Degrades to null
 * (and logs why, once) if the public bucket is not configured, rather than
 * failing a read over a deployment concern — the same stance hero promotions
 * take.
 */
export function mealImageUrl(imageKey: string): string | null {
  try {
    return publicMediaStorage.publicUrl(imageKey)
  } catch (err) {
    if (!warnedUnconfigured) {
      warnedUnconfigured = true
      imageLog.warn({ err }, "Public media is not configured — meal images render without a URL")
    }
    return null
  }
}

export function presentMealImage(
  image: { imageKey: string; width: number; height: number; blurDataUrl: string },
): MealImageView | null {
  const url = mealImageUrl(image.imageKey)
  return url ? { url, width: image.width, height: image.height, blurDataUrl: image.blurDataUrl } : null
}
