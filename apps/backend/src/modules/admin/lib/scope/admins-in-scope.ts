import { prisma, type Prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { SYSTEM_USER_ID } from "@/constants/system"

/*
 * Which administrators an admin's scope reaches. Admin identity management
 * moved to the Go backend (8F-2); what stays here serves the Express modules
 * that still need the rule — the audit log's actor filter. Same rule as Go's
 * (realms/admin/identity): a GLOBAL admin reaches everyone but the system
 * user, a COUNTRY admin the country and its markets, a MARKET admin its own
 * market's admins. Every tier is named; anything else reaches nobody.
 * `targetInScope` (rows) and `adminsInScopeWhere` (SQL) must agree;
 * scripts/audit/verify-admin-scope-queries.ts checks them on real rows.
 */

export type ScopeTier = "GLOBAL" | "COUNTRY" | "MARKET"

/** One well-formed scope; a MARKET scope's country is its area's own. */
export interface ResolvedScope {
  tier             : ScopeTier
  countryId        : string | null
  marketplaceAreaId: string | null
}

const TIER_RANK: Record<ScopeTier, number> = { GLOBAL: 0, COUNTRY: 1, MARKET: 2 }

export function resolvedScopeFrom(context: AdminScopeContext, valid: boolean): ResolvedScope | null {
  if (!valid) return null
  if (context.isGlobal) return { tier: "GLOBAL", countryId: null, marketplaceAreaId: null }
  const countryId = context.countryIds[0] ?? null
  if (context.tier === "COUNTRY" && countryId) return { tier: "COUNTRY", countryId, marketplaceAreaId: null }
  const areaId = context.marketplaceAreaIds[0] ?? null
  if (context.tier === "MARKET" && context.marketCountryId && areaId) {
    return { tier: "MARKET", countryId: context.marketCountryId, marketplaceAreaId: areaId }
  }
  return null
}

/** Both present, non-empty and equal (a missing id never matches). */
function presentAndEqual(a: string | null, b: string | null): boolean {
  return !!a && !!b && a === b
}

/**
 * Does `outer` cover `inner`? Inclusive by default; `strict` additionally
 * requires `inner` to sit at a LOWER tier.
 */
export function scopeContains(outer: ResolvedScope, inner: ResolvedScope, strict = false): boolean {
  if (strict && TIER_RANK[inner.tier] <= TIER_RANK[outer.tier]) return false
  switch (outer.tier) {
    case "GLOBAL":
      return true
    case "COUNTRY":
      return (inner.tier === "COUNTRY" || inner.tier === "MARKET") && presentAndEqual(inner.countryId, outer.countryId)
    case "MARKET":
      return inner.tier === "MARKET" && presentAndEqual(inner.marketplaceAreaId, outer.marketplaceAreaId)
    default:
      return false
  }
}

export function targetInScope(actorScope: ResolvedScope | null, targetScope: ResolvedScope | null): boolean {
  if (!actorScope) return false
  if (!targetScope) return actorScope.tier === "GLOBAL"
  return scopeContains(actorScope, targetScope)
}

/** The administrators a scope reaches, as a Prisma filter (AND-combine it). */
export function adminsInScopeWhere(scope: ResolvedScope | null): Prisma.AdminUserWhereInput {
  const nobody = { id: { in: [] } }
  if (!scope) return nobody
  const notSystem = { id: { not: SYSTEM_USER_ID } }
  switch (scope.tier) {
    case "GLOBAL":
      return notSystem
    case "COUNTRY":
      if (!scope.countryId) return nobody
      return { ...notSystem, scopes: { some: { scopeType: { in: ["COUNTRY", "MARKET"] }, countryId: scope.countryId } } }
    case "MARKET":
      if (!scope.marketplaceAreaId) return nobody
      return { ...notSystem, scopes: { some: { scopeType: "MARKET", marketplaceAreaId: scope.marketplaceAreaId } } }
    default:
      return nobody
  }
}

/** The ids of the administrators an admin's scope reaches; null = everyone (GLOBAL). */
export async function getManageableAdminUserIds(actorScopeContext: AdminScopeContext): Promise<string[] | null> {
  const scope = resolvedScopeFrom(actorScopeContext, true)
  if (scope?.tier === "GLOBAL") return null
  if (!scope) return []
  const rows = await prisma.adminUser.findMany({ where: adminsInScopeWhere(scope), select: { id: true } })
  return rows.map((u) => u.id)
}
