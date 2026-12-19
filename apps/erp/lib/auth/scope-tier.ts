import type { AdminScopeTier, AdminSessionData } from "@repo/types/admin-app"

/**
 * Scope tier — coarser than the raw scope rows, used for page/nav gating only
 * (the backend decides every read and write).
 * GLOBAL   → sees everything (super_admin, or any globally-scoped role).
 * COUNTRY  → sees only their assigned country.
 * MARKET   → sees only their assigned market (a Geography marketplace area):
 *            never a country-level rollup, so country-wide pages are off.
 * NONE     → an invalid or missing scope: nothing.
 */
export type ScopeTier = AdminScopeTier

export function getScopeTier(session: AdminSessionData): ScopeTier {
  // The server's answer (one scope per admin). A malformed assignment fails
  // closed there as NONE; re-deriving from the raw rows could disagree.
  if (session.scope.tier) return session.scope.tier
  const rows = session.scope.scopes ?? []
  if (session.scope.isGlobal || rows.some((s) => s.scopeType === "GLOBAL")) return "GLOBAL"
  if (rows.some((s) => s.scopeType === "COUNTRY")) return "COUNTRY"
  if (rows.some((s) => s.scopeType === "MARKET")) return "MARKET"
  return "NONE"
}

/** GLOBAL or COUNTRY: the tiers that act country-wide. An allowlist — any
 *  other tier (MARKET, NONE, or one added later) is not country-wide. */
export function isCountryWideTier(tier: ScopeTier): boolean {
  return tier === "GLOBAL" || tier === "COUNTRY"
}
