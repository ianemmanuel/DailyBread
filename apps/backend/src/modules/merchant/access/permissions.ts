import table from "./merchant.permissions.json"

/*
 * The fixed merchant roles and what each may do (merchant PLAN G.0, G-3).
 * The table is the Go backend's (internal/modules/merchant/internal/access);
 * merchant.permissions.json is its copy, held equal by the Go test
 * TestFixtureIsTheTable and by permissions.test.ts. Change it in Go first.
 */

export type MerchantRole = "MERCHANT_ADMIN" | "OUTLET_MANAGER" | "STAFF"

export type MerchantPermission =
  | "members.manage"
  | "merchant.profile.read"
  | "merchant.profile.manage"
  | "merchant.legal_entity.read"
  | "outlets.read"
  | "outlets.manage"
  | "outlets.availability.manage"
  | "outlets.hours.manage"
  | "outlets.profile.manage"
  | "menu.manage"
  | "listings.availability.manage"
  | "discounts.manage"
  | "finance.manage"
  | "documents.manage"
  | "orders.manage"

const TABLE = table as Record<MerchantRole, MerchantPermission[]>

export function permissionsOf(role: MerchantRole): MerchantPermission[] {
  return [...(TABLE[role] ?? [])]
}

export function hasPermission(role: MerchantRole, permission: MerchantPermission): boolean {
  return (TABLE[role] ?? []).includes(permission)
}
