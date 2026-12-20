import type { MerchantSessionMembership } from "@repo/types/merchant-app"

/*
 * What the signed-in member may use, for SHOWING and HIDING only. The Go backend
 * (and the Express routes it still leaves) refuse anything the role may not do:
 * hiding a link is never authorization (merchant PLAN 1.3).
 *
 * The permission codes are the backend's table (internal/modules/merchant/
 * internal/access). No membership means no permission: an unknown member sees
 * only what needs none.
 */
export type MembershipLike = Pick<MerchantSessionMembership, "permissions"> | null | undefined

/** True when the member holds ANY of the permissions (none listed: always true). */
export function canUse(member: MembershipLike, ...anyOf: string[]): boolean {
  if (anyOf.length === 0) return true
  const held = member?.permissions
  return !!held && anyOf.some((p) => held.includes(p))
}
