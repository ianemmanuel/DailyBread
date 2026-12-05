/**
 * TEST FIXTURE (8F-2 cutover, 2026-12-05): a frozen copy of the TS permission
 * catalog the delegation tests were written against. The catalog itself is the
 * Go backend's (iam/internal/realms/admin/catalog, ADR-0002 §3.4); this file
 * seeds nothing and goes with the Express identity code it tests.
 */
import { ALL_PERMISSION_KEYS, type PermissionKey } from './permissions.fixture'

// Keys here matched ROLES[].name in the (deleted) roles.data.ts at the cutover,
// not at the type level, since role names come from the DB-facing string union.
export const ROLE_POOLS: Record<string, PermissionKey[]> = {
  super_admin: ALL_PERMISSION_KEYS,

  identity_admin: [
    "admin_users:profiles:read",
    "admin_users:profiles:update",
    "admin_users:accounts:create",
    "admin_users:invitations:send",
    "admin_users:permissions:manage",
    //* Recovery/bootstrap authority over OTHER departments' grants. Ceiling
    //* only: granted individually to identity admins trusted with it.
    "admin_users:permissions:recover",
    "admin_users:accounts:suspend",
    "admin_users:accounts:reinstate",
    "admin_users:accounts:deactivate",
    "admin_users:roles:assign",
    "admin_users:accounts:manage_availability",
    "audit_logs:all:read",
    "settings:geography:read",
    "settings:zones:read",
    "merchants:reviewers:manage_availability",
  ],

  operations_admin: [
    "settings:geography:read",
    "settings:geography:write",
    "settings:zones:read",
    "settings:zones:write",
    "settings:zones:set_level",
    "settings:zones:receive_alert",
    "settings:merchant_types:read",
    "settings:merchant_types:write",
    //* The global food taxonomy (cuisines + dietary tags) sits with the same
    //* GLOBAL-only role that owns the merchant-type catalog. At GLOBAL scope
    //* this write creates and edits catalog entries.
    "settings:food_tags:read",
    "settings:food_tags:write",
    "settings:documents:read",
    "settings:documents:write",
    "finance:payment_methods:read",
    "finance:payment_methods:manage",
    "finance:configuration:read",
    "finance:configuration:manage",
    //* Tax. operations_admin is GLOBAL-only, so this grant reaches BOTH the
    //* category catalog and any country's rates — consistent with its
    //* country-launch-configuration remit, which already owns the merchant-type
    //* and food-tag catalogs.
    "finance:tax:read",
    "finance:tax:manage",
    //* Storefront merchandising. operations_admin owns what a market looks
    //* like once it is live, which is the same remit as the catalogs above.
    //* PUBLISH is granted here too: at GLOBAL scope this role is already the
    //* one trusted to change what every customer sees.
    "marketing:promotions:read",
    "marketing:promotions:manage",
    "marketing:promotions:publish",
  ],

  finance: [
    "merchants:accounts:read",
    "merchants:payout_accounts:manage",
    "merchants:accounts:commission_manage",
    // Read-only visibility into the merchant-category catalog — needed for
    // /finance/merchant-categories (category names/slugs to pick from), same
    // low-stakes-read reasoning as merchants:accounts:read above. Does NOT
    // include settings:merchant_types:write — finance can see categories,
    // not manage them.
    "settings:merchant_types:read",
    "finance:transactions:read",
    "finance:payouts:read",
    "finance:payouts:approve",
    "finance:payouts:reverse",
    "finance:discounts:read",
    "finance:discounts:create",
    "finance:discounts:deactivate",
    "finance:reports:read",
    "finance:reports:export",
    "finance:payment_methods:read",
    "finance:payment_methods:manage",
    "finance:configuration:read",
    "finance:configuration:manage",
    //* Tax. A statutory rate is the finance function's record to keep. The
    //* scope rule does the separating: a COUNTRY-scoped finance admin sets
    //* their own market's rates and tax position, while the global CATALOG
    //* stays GLOBAL-only (assertGlobalTaxScope), so extending this grant does
    //* not hand a country admin platform-wide vocabulary.
    "finance:tax:read",
    "finance:tax:manage",
    "orders:all:read",
    // RBAC Phase 1.1 — ceiling-only, like every RECEIVE_ESCALATION: granted
    // individually to a designated superior (a GLOBAL finance lead, a COUNTRY
    // finance head), who may then grant finance admins in their scope the
    // finance keys they themselves hold (assertCanDelegatePermissions).
    "admin_users:permissions:manage",
  ],

  merchant_ops: [
    //* Food taxonomy. merchant_ops is COUNTRY/CITY-scoped, so this write can
    //* only ever reach the per-country enablement path — assertGlobalScope
    //* refuses the catalog mutations outright. That is the whole point: a
    //* country team curates which cuisines and dietary tags their market
    //* offers, without being able to invent global vocabulary.
    "settings:food_tags:read",
    "settings:food_tags:write",
    "merchants:accounts:read",
    "merchants:accounts:create",
    "merchants:accounts:suspend",
    "merchants:accounts:reinstate",
    "merchants:accounts:ban",
    "merchants:accounts:export",
    "merchants:accounts:compliance_manage",
    // Roadmap "Finance domain" (CLAUDE.md) — a ceiling-only addition, not a
    // default grant (see loadPermissions.ts: the role pool is what CAN be
    // individually granted, never auto-applied). Lets a super_admin/
    // identity_admin selectively hand finance-report visibility to a
    // specific merchant_ops admin ("regulated" access) without promoting
    // them to the finance role outright.
    "finance:reports:read",
    "merchants:compliance:read",
    "merchants:compliance:claim",
    "merchants:compliance:escalate",
    "merchants:compliance:receive_escalation",
    "merchants:compliance:reassign",
    "merchants:compliance:receive_stale_alert",
    "merchants:payout_accounts:manage",
    "merchants:accounts:commission_manage",
    "merchants:appeals:read",
    "merchants:appeals:manage",
    "merchants:payout_accounts:claim",
    "merchants:payout_accounts:escalate",
    "merchants:payout_accounts:reassign",
    // Ceiling-only, like every other RECEIVE_ESCALATION — granted
    // individually to senior reviewers, never automatic.
    "merchants:payout_accounts:receive_escalation",
    "merchants:appeals:claim",
    "merchants:appeals:escalate",
    "merchants:appeals:reassign",
    "merchants:appeals:receive_escalation",
    "merchants:appeals:receive_stale_alert",
    "merchants:profiles:read",
    "merchants:profiles:moderate",
    "merchants:meals:read",
    "merchants:meals:moderate",
    // Ceiling-only: the marketplace sanction, granted separately from review.
    "merchants:meals:enforce",
    "merchants:outlets:read",
    "merchants:outlets:moderate",
    "merchants:outlets:inspect",
    "merchants:applications:read",
    "merchants:applications:review",
    "merchants:applications:approve",
    "merchants:applications:reject",
    "merchants:applications:claim",
    "merchants:applications:reassign",
    "merchants:applications:escalate",
    "merchants:documents:view",
    "finance:discounts:read",
    "orders:all:read",
    "settings:geography:read",
    // Operational-zone management for a city launch team. read/write are
    // routine for a CITY-scoped merchant_ops admin; set_level (turning meal
    // plans on in a zone) is a ceiling entry — grant it individually to a
    // trusted city lead, same "in the pool, not auto-granted" pattern as
    // finance:reports:read above.
    "settings:zones:read",
    "settings:zones:write",
    "settings:zones:set_level",
    "settings:zones:receive_alert",
    "settings:documents:read",
    "settings:merchant_types:read",
    // RBAC Phase 1.1 — ceiling-only: granted individually to a designated
    // merchant_ops lead, who may then grant merchant_ops admins in their scope the
    // merchant_ops keys they themselves hold (assertCanDelegatePermissions).
    "admin_users:permissions:manage",
    // Ceiling-only: authoring the reasons for actions the author can configure
    // (a meals lead writes meal reasons) — admin/lib/reasons/reason-actions.ts.
    "settings:action_reasons:write",
  ],

  customer_care: [
    "customers:profiles:read",
    "customers:orders:read",
    "customers:orders:refund",
    "customers:accounts:suspend",
    "customers:accounts:reinstate",
    "orders:all:read",
    "merchants:accounts:read",
    // Ceiling-only: look up dishes and listings for a complaint. Read only —
    // no moderation or enforcement.
    "merchants:meals:read",
  ],

  courier_ops: [
    "couriers:profiles:read",
    "couriers:applications:approve",
    "couriers:deliveries:assign",
    "couriers:accounts:suspend",
    "couriers:accounts:reinstate",
    "orders:all:read",
    // Courier ops plans logistics around zones — needs to see them, and to
    // be alerted when one is suspended/retired or its level changes (which
    // changes what deliveries happen there). Both are ceiling entries for
    // this role pending the wider permissions review.
    "settings:zones:read",
    "settings:zones:receive_alert",
  ],
}