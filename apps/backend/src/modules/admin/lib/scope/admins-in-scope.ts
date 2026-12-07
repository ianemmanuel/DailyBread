import { prisma, type Prisma } from "@repo/db"
import type { AdminScopeContext } from "@repo/types/backend"
import { SYSTEM_USER_ID } from "@/constants/system"

/*
 * Which administrators an admin's scope reaches. Admin identity management
 * moved to the Go backend (8F-2); what stays here serves the Express modules
 * that still need the rule — the audit log's actor filter. Same rule as Go's
 * (realms/admin/identity): a GLOBAL admin reaches everyone but the system
 * user, a COUNTRY admin the country and its cities, a CITY admin its city.
 * `targetInScope` (rows) and `adminsInScopeWhere` (SQL) must agree;
 * scripts/audit/verify-admin-scope-queries.ts checks them on real rows.
 */

export type ScopeTier = "GLOBAL" | "COUNTRY" | "CITY"

/** One well-formed scope; a CITY scope's country is the city's own. */
export interface ResolvedScope {
  tier     : ScopeTier
  countryId: string | null
  cityId   : string | null
}

const TIER_RANK: Record<ScopeTier, number> = { GLOBAL: 0, COUNTRY: 1, CITY: 2 }

export function resolvedScopeFrom(context: AdminScopeContext, valid: boolean): ResolvedScope | null {
  if (!valid) return null
  if (context.isGlobal) return { tier: "GLOBAL", countryId: null, cityId: null }
  const countryId = context.countryIds[0] ?? null
  if (context.tier === "COUNTRY" && countryId) return { tier: "COUNTRY", countryId, cityId: null }
  const cityId = context.cityIds[0] ?? null
  if (context.tier === "CITY" && countryId && cityId) return { tier: "CITY", countryId, cityId }
  return null
}

/**
 * Does `outer` cover `inner`? Inclusive by default; `strict` additionally
 * requires `inner` to sit at a LOWER tier.
 */
export function scopeContains(outer: ResolvedScope, inner: ResolvedScope, strict = false): boolean {
  if (strict && TIER_RANK[inner.tier] <= TIER_RANK[outer.tier]) return false
  if (outer.tier === "GLOBAL") return true
  if (outer.tier === "COUNTRY") return inner.tier !== "GLOBAL" && inner.countryId === outer.countryId
  // A CITY scope contains only itself.
  return inner.tier === "CITY" && inner.cityId === outer.cityId
}

export function targetInScope(actorScope: ResolvedScope | null, targetScope: ResolvedScope | null): boolean {
  if (!actorScope) return false
  if (!targetScope) return actorScope.tier === "GLOBAL"
  return scopeContains(actorScope, targetScope)
}

/** The administrators a scope reaches, as a Prisma filter (AND-combine it). */
export function adminsInScopeWhere(scope: ResolvedScope | null): Prisma.AdminUserWhereInput {
  if (!scope) return { id: { in: [] } }
  const notSystem = { id: { not: SYSTEM_USER_ID } }
  if (scope.tier === "GLOBAL") return notSystem
  if (scope.tier === "COUNTRY") {
    return {
      ...notSystem,
      scopes: { some: { OR: [
        { scopeType: "COUNTRY", countryId: scope.countryId },
        { scopeType: "CITY", city: { countryId: scope.countryId! } },
      ] } },
    }
  }
  return { ...notSystem, scopes: { some: { scopeType: "CITY", cityId: scope.cityId } } }
}

/** The ids of the administrators an admin's scope reaches; null = everyone (GLOBAL). */
export async function getManageableAdminUserIds(actorScopeContext: AdminScopeContext): Promise<string[] | null> {
  const scope = resolvedScopeFrom(actorScopeContext, true)
  if (scope?.tier === "GLOBAL") return null
  if (!scope) return []
  const rows = await prisma.adminUser.findMany({ where: adminsInScopeWhere(scope), select: { id: true } })
  return rows.map((u) => u.id)
}
