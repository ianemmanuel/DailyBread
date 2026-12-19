import type { AdminScopeContext, ScopeEntry } from "@repo/types/backend"
import { ApiError } from "@/middleware/error"

/*
 * ONE ADMIN → ONE ROLE → many permissions → ONE SCOPE (Go ADR-0002 §2.4, §7).
 *
 *   GLOBAL  — no country, no market
 *   COUNTRY — exactly one country, no market
 *   MARKET  — exactly one marketplace area (Geography); its country is the
 *             AREA'S country, read from the area row, and must equal the
 *             stored countryId (the composite foreign key already holds them
 *             together; a disagreement fails closed)
 *
 * Anything else — zero rows, two rows, a malformed row, the retired CITY tier —
 * is NOT reinterpreted. It fails closed to NO_SCOPE (tier NONE).
 *
 * A MARKET scope is never country-wide: its countryIds is EMPTY and its area's
 * country is only the `marketCountryId` label. A module that filters by
 * countryIds alone therefore gives a market admin nothing, never its country
 * (slice 13 removed the country fold that made a CITY admin country-wide).
 */

/** A stored scope row as loaded for the request, with its area's own facts. */
export interface StoredScopeRow {
  scopeType        : string
  countryId        : string | null
  marketplaceAreaId: string | null
  /** marketplaceArea.countryId — the authority for a MARKET row's country. */
  areaCountryId    : string | null
}

/** The scope a malformed or invalid assignment resolves to: nothing at all. */
export const NO_SCOPE: AdminScopeContext = Object.freeze({
  isGlobal: false, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "NONE",
}) as AdminScopeContext

/** Pure. Exactly one well-formed row → its context; anything else → NO_SCOPE. */
export function deriveScopeContext(rows: readonly StoredScopeRow[]): {
  scope: AdminScopeContext
  valid: boolean
} {
  if (rows.length !== 1) return { scope: NO_SCOPE, valid: false }
  const [row] = rows as [StoredScopeRow]

  if (row.scopeType === "GLOBAL" && !row.countryId && !row.marketplaceAreaId) {
    return { scope: { isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null, tier: "GLOBAL" }, valid: true }
  }
  if (row.scopeType === "COUNTRY" && row.countryId && !row.marketplaceAreaId) {
    return { scope: { isGlobal: false, countryIds: [row.countryId], marketplaceAreaIds: [], marketCountryId: null, tier: "COUNTRY" }, valid: true }
  }
  if (row.scopeType === "MARKET" && row.marketplaceAreaId && row.areaCountryId && row.countryId === row.areaCountryId) {
    return {
      scope: { isGlobal: false, countryIds: [], marketplaceAreaIds: [row.marketplaceAreaId], marketCountryId: row.areaCountryId, tier: "MARKET" },
      valid: true,
    }
  }
  return { scope: NO_SCOPE, valid: false }
}

/** GLOBAL or COUNTRY: the only tiers that act country-wide. An allowlist. */
export function isCountryWide(scope: Pick<AdminScopeContext, "isGlobal" | "countryIds" | "tier">): boolean {
  if (scope.tier !== undefined) return scope.tier === "GLOBAL" || scope.tier === "COUNTRY"
  return scope.isGlobal || scope.countryIds.length > 0
}

/**
 * Pure. Validates a REQUESTED assignment: exactly one entry of the right shape.
 * Assignment is the Go backend's (identity); kept for scripts and tests.
 */
export function assertSingleScopeShape(entries: readonly ScopeEntry[] | undefined): ScopeEntry {
  if (!entries || entries.length !== 1) {
    throw new ApiError(400, "An admin has exactly one scope: global, one country, or one market", "SINGLE_SCOPE_REQUIRED")
  }
  const [entry] = entries as [ScopeEntry]
  switch (entry.scopeType) {
    case "GLOBAL":
      if (entry.countryId || entry.marketplaceAreaId) {
        throw new ApiError(400, "A global scope names no country or market", "INVALID_SCOPE_SHAPE")
      }
      return { scopeType: "GLOBAL" }
    case "COUNTRY":
      if (!entry.countryId || entry.marketplaceAreaId) {
        throw new ApiError(400, "A country scope names exactly one country and no market", "INVALID_SCOPE_SHAPE")
      }
      return { scopeType: "COUNTRY", countryId: entry.countryId }
    case "MARKET":
      if (!entry.marketplaceAreaId) {
        throw new ApiError(400, "A market scope names exactly one market", "INVALID_SCOPE_SHAPE")
      }
      return { scopeType: "MARKET", marketplaceAreaId: entry.marketplaceAreaId, ...(entry.countryId ? { countryId: entry.countryId } : {}) }
    default:
      throw new ApiError(400, "Unknown scope type", "INVALID_SCOPE_SHAPE")
  }
}
