import { logger } from "@/lib/pino/logger"
import { R2Service } from "@/lib/r2/r2.service"

/*
 * The merchant profile is the Go backend's (merchant PLAN 1.7), and so is
 * whether a merchant sells (4.9). What stays here is the signing of a profile's
 * private media for the ERP's moderation page, which Express still serves.
 */
const serviceLog = logger.child({ module: "merchant-profile-service" })

/*
 * The bucket is private, so a stored key is only ever useful as a short-lived
 * signed URL. Exported because the ADMIN moderation surface needs exactly the
 * same treatment: /merchants/profiles/[id] has to show the logo and cover, or a
 * moderator cannot act on an inappropriate image. Admin importing merchant is
 * allowed (the ban is the other direction); duplicating the signing would give
 * two places that could drift on how a failure degrades.
 */
export async function signProfileMediaUrls(
  profile: { logoStorageKey: string | null; coverStorageKey: string | null },
): Promise<{ logoUrl: string | null; coverImageUrl: string | null }> {
  const [logoUrl, coverImageUrl] = await Promise.all([
    signOrNull(profile.logoStorageKey),
    signOrNull(profile.coverStorageKey),
  ])
  return { logoUrl, coverImageUrl }
}

async function signOrNull(storageKey: string | null): Promise<string | null> {
  if (!storageKey) return null
  try {
    return await R2Service.generateViewUrl(storageKey)
  } catch (err) {
    serviceLog.warn({ err, storageKey }, "Failed to sign profile media URL")
    return null
  }
}
