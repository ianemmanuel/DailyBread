import type { AdminScopeContext } from "@repo/types/backend"

import { ApiError } from "@/errors/ApiError"
import type { HeroScope } from "./heroPromotion.rules"

/*
 * Marketing authorization guards — thin wrappers over the AdminScopeContext
 * that buildScopeContext already put on the request. No new mechanism:
 * requirePermission still gates the route, and this adds the scope-tier rule
 * on top.
 *
 * The marketing module's OWN copy rather than an import of tax's or finance's
 * near-identical helpers, deliberately and for the same reason they each carry
 * their own: a module meant to survive extraction must not depend on a
 * sibling's internal lib for something this small.
 *
 * The rule follows how far the promotion REACHES (every tier named, an
 * allowlist; anything else is refused):
 *
 *   GLOBAL  — every customer in every market sees it.       GLOBAL scope only.
 *   COUNTRY — every market in one country.                  GLOBAL, or a
 *                                                           COUNTRY admin of it.
 *   MARKET  — one market (a Geography MarketplaceArea).     GLOBAL, a COUNTRY
 *                                                           admin of its country,
 *                                                           or a MARKET admin of
 *                                                           that very area.
 *
 * A MARKET admin's scope names its area (slice 13), matched by id — never a
 * City, a slug or a guess. A MARKET admin never sets a COUNTRY or GLOBAL
 * promotion: its scope carries no country in countryIds.
 */

/** COUNTRY tier; a hand-built context without a tier (jobs, tests) reads as
 *  country by its countryIds — a MARKET scope never has any. */
function isCountryTier(scope: AdminScopeContext): boolean {
  return scope.tier === "COUNTRY" || scope.tier === undefined
}

export function assertGlobalPromotionScope(scope: AdminScopeContext): void {
  if (!scope.isGlobal) {
    throw new ApiError(
      403,
      "A global promotion can only be set by a globally-scoped admin",
      "MARKETING_SCOPE_FORBIDDEN",
    )
  }
}

/** A country promotion is country-WIDE merchandising: GLOBAL, or COUNTRY tier
 *  of that country. */
export function assertCountryPromotionScope(
  scope: AdminScopeContext,
  countryId: string,
): void {
  if (scope.isGlobal) return
  if (scope.tier === "MARKET") {
    throw new ApiError(
      403,
      "Market-scoped admins cannot set country-wide promotions",
      "MARKETING_SCOPE_FORBIDDEN",
    )
  }
  if (isCountryTier(scope) && scope.countryIds.includes(countryId)) return
  throw new ApiError(403, "This country is outside your scope", "MARKETING_SCOPE_FORBIDDEN")
}

/** A market promotion: GLOBAL; a COUNTRY admin of the market's own country;
 *  a MARKET admin of exactly this area. */
export function assertMarketPromotionScope(
  scope: AdminScopeContext,
  target: { marketplaceAreaId: string | null; countryId: string | null },
): void {
  if (scope.isGlobal) return
  if (isCountryTier(scope) && !!target.countryId && scope.countryIds.includes(target.countryId)) return
  if (
    scope.tier === "MARKET" &&
    !!target.marketplaceAreaId &&
    scope.marketplaceAreaIds.includes(target.marketplaceAreaId) &&
    !!target.countryId && target.countryId === scope.marketCountryId
  ) return

  throw new ApiError(403, "This market is outside your scope", "MARKETING_SCOPE_FORBIDDEN")
}

/** The one entry point: dispatches on the promotion's own reach. */
export function assertPromotionScope(
  scope: AdminScopeContext,
  promotionScope: HeroScope,
  target: { marketplaceAreaId: string | null; countryId: string | null },
): void {
  switch (promotionScope) {
    case "GLOBAL":
      return assertGlobalPromotionScope(scope)
    case "COUNTRY":
      return assertCountryPromotionScope(scope, target.countryId ?? "")
    case "MARKET":
      return assertMarketPromotionScope(scope, target)
  }
}

/**
 * Whether the caller may WRITE this promotion.
 *
 * Deliberately implemented by running the very guard that would refuse the
 * write, rather than by restating its conditions. Two expressions of one
 * authorization rule always drift, and the failure mode here is the worst kind
 * — a UI that offers an action the server then refuses, or worse, hides one it
 * would have allowed. This cannot disagree with `assertPromotionScope` because
 * it IS `assertPromotionScope`.
 *
 * Used to tell the ERP which promotions to render as editable. It is a UI
 * affordance, never the enforcement: every write path still calls the assert.
 */
export function canManagePromotion(
  scope: AdminScopeContext,
  promotionScope: HeroScope,
  target: { marketplaceAreaId: string | null; countryId: string | null },
): boolean {
  try {
    assertPromotionScope(scope, promotionScope, target)
    return true
  } catch {
    return false
  }
}

/*
 * READING IS NOT SCOPED, and that is a deliberate product decision (explicit
 * direction).
 *
 * Every admin holding `marketing:promotions:read` sees every promotion at
 * every scope. A hero promotion is PUBLIC marketing copy — any customer in the
 * target market can see it simply by opening the app — so there is nothing to
 * protect, and a marketing team that cannot see what the other markets are
 * running will duplicate and contradict them.
 *
 * This is why principle 6 ("opaque ids 404, never 403") does not apply here:
 * that rule exists to stop an id space being probed for the existence of
 * things a caller should not know about. Nothing here is secret, so a write
 * refused for scope now answers 403 — the honest answer — instead of
 * pretending the row does not exist.
 *
 * There was previously a `promotionScopeWhere` narrowing every list and read.
 * It was removed rather than widened: a filter that returns everything is a
 * filter the next reader has to prove is a no-op.
 */
