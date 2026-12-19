import type { Metadata } from "next"

import { HeroPromotionForm } from "@/components/marketing/HeroPromotionForm"
import { getAdminSession } from "@/lib/auth/session"
import { getScopeTier } from "@/lib/auth/scope-tier"
import { reachesFor } from "@/lib/marketing/reaches"
import { loadScopedCountries } from "../places"

export const metadata: Metadata = { title: "New hero promotion" }

export default async function NewHeroPromotionPage() {
  /* The tier decides which reaches the form offers. Both calls are deduped by
   * Next within a render pass, so asking for the session here costs nothing
   * beyond what the dashboard layout already fetched. */
  const [session, countries] = await Promise.all([
    getAdminSession(),
    loadScopedCountries(),
  ])
  const tier = getScopeTier(session)

  return (
    <div className="space-y-5">
      <div>
        <h1 className="text-lg font-semibold">New hero promotion</h1>
        <p className="text-sm text-muted-foreground">
          Saved as a draft. Publishing it is a separate step.
        </p>
      </div>
      {reachesFor(tier).length === 0 ? (
        /* No valid scope: the server refuses every reach (lib/scope.ts in
         * the marketing module); saying so beats a form that 403s. */
        <p className="admin-card text-sm text-muted-foreground">
          Your account has no valid scope, so it cannot place hero promotions.
        </p>
      ) : (
        <HeroPromotionForm countries={countries} tier={tier} />
      )}
    </div>
  )
}
