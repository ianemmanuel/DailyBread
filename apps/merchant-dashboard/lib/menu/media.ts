"use client"

import { uploadToPresignedUrl } from "@/lib/onboarding/upload"
import { clientFetch } from "@/lib/api/client"
import {
  validateImage, releasePreview, ALLOWED_IMAGE_LABEL, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES,
} from "@/lib/profile/media"

/*
 * Photos, on the app's one upload pipeline: ask where to put it → PUT straight
 * to R2 → hold what the upload is called → submit that with the form. The
 * server checks and processes it on save, and an unsaved one expires.
 * An item's photos and a menu's picture go the same way.
 */

export { validateImage, releasePreview, ALLOWED_IMAGE_LABEL, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES }

type Progress = (percent: number) => void
const describe = (file: File) => JSON.stringify({ contentType: file.type, fileSize: file.size })

export async function uploadPhoto(file: File, onProgress: Progress): Promise<{ uploadId: string; previewUrl: string }> {
  const { uploadUrl, uploadId } = await clientFetch<{ uploadUrl: string; uploadId: string }>(
    "/api/catalogue/images/uploads", { method: "POST", body: describe(file) },
  )
  await uploadToPresignedUrl(uploadUrl, file, onProgress)
  return { uploadId, previewUrl: URL.createObjectURL(file) }
}

/** Forgets an upload removed before saving. Best effort: it expires anyway. */
export async function discardPhoto(uploadId: string): Promise<void> {
  await clientFetch(`/api/catalogue/images/uploads/${uploadId}`, { method: "DELETE" }).catch(() => {})
}
