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
 *
 * Two owners: an ITEM's photo is the Go backend's (/catalogue/images/uploads,
 * an upload id); a MENU's logo is still the Express backend's (a staging key).
 */

export { validateImage, releasePreview, ALLOWED_IMAGE_LABEL, ALLOWED_IMAGE_TYPES, MAX_IMAGE_SIZE_BYTES }

type Progress = (percent: number) => void
const describe = (file: File) => JSON.stringify({ contentType: file.type, fileSize: file.size })

export async function uploadItemPhoto(file: File, onProgress: Progress): Promise<{ uploadId: string; previewUrl: string }> {
  const { uploadUrl, uploadId } = await clientFetch<{ uploadUrl: string; uploadId: string }>(
    "/api/catalogue/images/uploads", { method: "POST", body: describe(file) },
  )
  await uploadToPresignedUrl(uploadUrl, file, onProgress)
  return { uploadId, previewUrl: URL.createObjectURL(file) }
}

/** Forgets an upload removed before saving. Best effort: it expires anyway. */
export async function discardItemPhoto(uploadId: string): Promise<void> {
  await clientFetch(`/api/catalogue/images/uploads/${uploadId}`, { method: "DELETE" }).catch(() => {})
}

export async function uploadMenuLogo(file: File, onProgress: Progress): Promise<{ storageKey: string; previewUrl: string }> {
  const { uploadUrl, storageKey } = await clientFetch<{ uploadUrl: string; storageKey: string }>(
    "/api/menu/images/presign", { method: "POST", body: describe(file) },
  )
  await uploadToPresignedUrl(uploadUrl, file, onProgress)
  return { storageKey, previewUrl: URL.createObjectURL(file) }
}

/** Best effort: the backend refuses to delete a logo a saved menu points at. */
export async function discardMenuLogo(storageKey: string): Promise<void> {
  await clientFetch("/api/menu/images", { method: "DELETE", body: JSON.stringify({ storageKey }) }).catch(() => {})
}
