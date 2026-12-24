import { cache } from "react"
import { redirect } from "next/navigation"
import { backendFetch, BackendApiError } from "@/lib/api/server"
import type { MerchantSessionData } from "@repo/types/merchant-app"
import { canUse } from "./access"

/*
 * Server-only. The merchant-dashboard's routing/access brain.
 *
 * "/" is the one router (app/page.tsx) — it inspects lifecycle + readiness
 * and sends the merchant to the right place. These guards are the enforcement
 * for a merchant who navigates straight to a protected route instead:
 *
 *   requireSetupAccess()       — an ACTIVE merchant (readiness NOT required)
 *   requireOperationalAccess() — an ACTIVE, selling-ready merchant
 *
 * Both bounce anything else back to "/", which re-routes it correctly (to
 * onboarding, the application-status screen, the suspended/banned notice,
 * or /setup). They are a UX boundary — the real authorization lives in the
 * backend, whichever page called it.
 *
 * getMerchantSession is React-cached so a layout and the page's own guard in
 * the same render share a single /auth/session round-trip.
 */
export const getMerchantSession = cache(async (): Promise<MerchantSessionData | null> => {
  try {
    return await backendFetch<MerchantSessionData>("/merchant/v1/auth/session")
  } catch (err) {
    if (err instanceof BackendApiError && err.code === "UNAUTHENTICATED") redirect("/sign-in")
    // Identity not synced yet, or backend degraded — "/" renders the right
    // notice for these; a protected route just sends the merchant there.
    if (err instanceof BackendApiError && (err.code === "MERCHANT_USER_NOT_FOUND" || err.code === "SERVICE_UNAVAILABLE")) {
      return null
    }
    throw err
  }
})

/**
 * An ACTIVE merchant with a location that may trade, as the backend says. When
 * its answer could not be read the merchant is let through: unknown is never
 * "not set up", and each page still shows only what the backend returns.
 */
export function isSellingReady(session: MerchantSessionData | null): boolean {
  return session?.state === "ACTIVE" && (session.setupStatus?.operational ?? true)
}

export async function requireSetupAccess(): Promise<MerchantSessionData> {
  const session = await getMerchantSession()
  if (!session || session.state !== "ACTIVE") redirect("/")
  return session
}

/**
 * A page for members holding ANY of the permissions; another member goes back
 * to "/". A UX boundary like the guards above: the routes behind the page
 * refuse the same member (403 / 404) whatever this page showed.
 */
export async function requirePermission(...anyOf: string[]): Promise<MerchantSessionData> {
  const session = await requireSetupAccess()
  if (!canUse(session.membership, ...anyOf)) redirect("/")
  return session
}

/** A merchant suspended over its documents alone may still put them right. */
export const documentsOpen = (session: MerchantSessionData | null): boolean =>
  session?.state === "ACTIVE" || (session?.state === "SUSPENDED" && session.merchantAccount?.documentsOpen === true)

export async function requireDocumentsAccess(): Promise<MerchantSessionData> {
  const session = await getMerchantSession()
  if (!session || !documentsOpen(session) || !canUse(session.membership, "documents.manage")) redirect("/")
  return session
}

export async function requireOperationalAccess(): Promise<MerchantSessionData> {
  const session = await getMerchantSession()
  if (!session || session.state !== "ACTIVE") redirect("/")
  if (!isSellingReady(session)) redirect("/setup")
  return session
}
