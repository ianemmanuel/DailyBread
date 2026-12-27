import type { Prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"

/*
 * The scope of something that belongs to ONE outlet (an outlet's menu). It
 * follows the outlet:
 *
 *   GLOBAL  — every outlet (null: no narrowing)
 *   COUNTRY — outlets whose merchant is in the admin's country
 *   MARKET  — the outlets Geography places in their area (MarketReach,
 *             resolved per request by services/marketReach.ts). Without a
 *             reach: nothing.
 *   anything else (NONE) — nothing.
 *
 * Every tier is named (an allowlist). A MARKET scope carries no country in
 * countryIds, so it can never read country-wide. A City is never a scope.
 */
export interface MarketReach {
  /** The outlets placed in the admin's market. */
  outletIds: readonly string[]
}

export function outletScopeWhere(scope: AdminScopeContext, reach?: MarketReach): Prisma.OutletWhereInput | null {
  if (scope.isGlobal) return null
  switch (scope.tier) {
    case "MARKET":
      return { id: { in: [...(reach?.outletIds ?? [])] } }
    case "COUNTRY":
    case undefined: // a hand-built country context (jobs, tests)
      return { merchant: { countryId: { in: scope.countryIds } } }
    default:
      return { id: { in: [] } }
  }
}
