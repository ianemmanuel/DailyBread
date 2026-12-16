import type { HeroPromotionScope } from "@repo/types/admin-app"

import type { ScopeTier } from "@/lib/auth/scope-tier"

/*
 * Which reaches a scope tier may author a hero promotion at, widest first.
 *
 * Offered by TIER, not by permission: :manage says you may author promotions,
 * the tier says how far yours may reach. The server enforces the same rule
 * (assertPromotionScope in the marketing module); this only stops an admin
 * filling in a form that was always going to 403.
 *
 * A CITY tier gets none: an admin's city scope names a City, which is not a
 * market, so market promotions wait for market scopes (geography slice 13).
 *
 * A plain module, not part of the "use client" picker, so the new-promotion
 * page (a Server Component) can call it too.
 */
export function reachesFor(tier: ScopeTier): HeroPromotionScope[] {
  if (tier === "GLOBAL") return ["GLOBAL", "COUNTRY", "MARKET"]
  if (tier === "COUNTRY") return ["COUNTRY", "MARKET"]
  return []
}

/** The reach a new promotion starts on: the widest this admin may author.
 *  Only used for a tier that may author one (the new page checks). */
export function defaultReachFor(tier: ScopeTier): HeroPromotionScope {
  return reachesFor(tier)[0] ?? "MARKET"
}
