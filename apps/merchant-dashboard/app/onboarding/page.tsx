import { redirect } from "next/navigation"
import { backendFetch } from "@/lib/api/server"
import { onboardingRouteForState } from "@/lib/onboarding/lifecycle"
import type { MerchantSessionData } from "@repo/types/merchant-app"

//* Entry point — always redirects to whichever step matches the
//* merchant's actual backend-derived state. Never a page in its own right.
export default async function OnboardingIndexPage() {
  const session = await backendFetch<MerchantSessionData>("/merchant/v1/auth/session")
  redirect(onboardingRouteForState(session.state))
}
