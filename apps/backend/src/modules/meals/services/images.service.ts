import { logger } from "@/lib/pino/logger"
import { publicMediaStorage } from "@/lib/storage/publicMedia.storage"

/*
 * How any reader is given a dish's photograph. The photographs themselves, and
 * menus' pictures, are the Go backend's to write.
 */

const imageLog = logger.child({ module: "meal-images" })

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
