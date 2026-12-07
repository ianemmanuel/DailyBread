/**
 * TEST FIXTURE (8F-2 cutover, 2026-12-05): a frozen copy of the TS permission
 * catalog the delegation tests were written against. The catalog itself is the
 * Go backend's (iam/internal/realms/admin/catalog, ADR-0002 §3.4); this file
 * seeds nothing and goes with the Express identity code it tests.
 */
/**
 * Permission naming convention:
 *   key    : "module:submodule:action"  (machine-readable, used in code)
 *   display: For the permission picker UI, the key is split on ":" and the
 *            module prefix is shown as the group header.
 *            E.g. "merchants:applications:approve" shows as "applications:approve"
 *            under the "Merchants" group header.
 *
 * description: Full sentence. Tells the identity admin exactly what granting
 *   this permission allows the user to do — no ambiguity.
 */

export const PERMISSIONS = [
  // ── Merchants ──────────────────────────────────────────────────────────────
  {
    key        : "merchants:accounts:read",
    module     : "merchants",
    description: "View merchant account profiles, status, outlets, and payout accounts",
  },
  {
    key        : "merchants:accounts:create",
    module     : "merchants",
    description: "Manually create a merchant account (admin-assisted onboarding, bypasses application flow)",
  },
  {
    key        : "merchants:accounts:suspend",
    module     : "merchants",
    description: "Suspend an active merchant account and block all merchant login sessions",
  },
  {
    key        : "merchants:accounts:reinstate",
    module     : "merchants",
    description: "Reinstate a suspended merchant account and restore access",
  },
  {
    key        : "merchants:accounts:ban",
    module     : "merchants",
    description: "Permanently ban a merchant account from the platform",
  },
  {
    key        : "merchants:accounts:export",
    module     : "merchants",
    description: "Export merchant account data as CSV for reporting or compliance",
  },
  {
    key        : "merchants:accounts:compliance_manage",
    module     : "merchants",
    description: "Waive or un-waive a merchant's compliance issue, and notify a merchant about one",
  },
  {
    key        : "merchants:compliance:read",
    module     : "merchants",
    description: "View the cross-merchant compliance queue (missing, expired, and expiring documents)",
  },
  {
    key        : "merchants:compliance:claim",
    module     : "merchants",
    description: "Claim an unclaimed compliance case to work on it",
  },
  {
    key        : "merchants:compliance:escalate",
    module     : "merchants",
    description: "Escalate a compliance case to the senior-review pool",
  },
  {
    key        : "merchants:compliance:receive_escalation",
    module     : "merchants",
    description: "Claim compliance cases from the escalation pool (country-scoped admins only, for their own country)",
  },
  {
    key        : "merchants:compliance:reassign",
    module     : "merchants",
    description: "Reassign a compliance case directly to another admin",
  },
  {
    key        : "merchants:compliance:receive_stale_alert",
    module     : "merchants",
    description: "Receive an in-app notification when a compliance case sits unclaimed too long (country-scoped admins only, for their own country)",
  },
  {
    key        : "merchants:payout_accounts:manage",
    module     : "merchants",
    description: "Manually verify or reject a merchant's payout (bank/mobile-money/wallet) account",
  },
  {
    key        : "merchants:payout_accounts:claim",
    module     : "merchants",
    description: "Take ownership of a payout account awaiting manual verification",
  },
  {
    key        : "merchants:payout_accounts:escalate",
    module     : "merchants",
    description: "Hand a claimed payout account back to the open escalation pool",
  },
  {
    key        : "merchants:payout_accounts:reassign",
    module     : "merchants",
    description: "Supervisory override — move a payout account review to another admin",
  },
  {
    key        : "merchants:payout_accounts:receive_escalation",
    module     : "merchants",
    description: "Claim payout accounts escalated into the open pool",
  },
  {
    key        : "merchants:accounts:commission_manage",
    module     : "merchants",
    description: "Change a merchant's commission rate (recorded in a versioned history)",
  },
  {
    key        : "merchants:appeals:read",
    module     : "merchants",
    description: "View formal appeals logged against a rejected application, suspension, or ban",
  },
  {
    key        : "merchants:appeals:manage",
    module     : "merchants",
    description: "Log a formal appeal, and resolve one you currently hold the claim on",
  },
  {
    key        : "merchants:appeals:claim",
    module     : "merchants",
    description: "Claim an unclaimed appeal to work on it",
  },
  {
    key        : "merchants:appeals:escalate",
    module     : "merchants",
    description: "Escalate an appeal to the senior-review pool",
  },
  {
    key        : "merchants:appeals:reassign",
    module     : "merchants",
    description: "Reassign an appeal directly to another admin",
  },
  {
    key        : "merchants:appeals:receive_escalation",
    module     : "merchants",
    description: "Claim appeals from the escalation pool (country-scoped admins only, for their own country)",
  },
  {
    key        : "merchants:appeals:receive_stale_alert",
    module     : "merchants",
    description: "Receive an in-app notification when an appeal sits unclaimed too long (country-scoped admins only, for their own country)",
  },
  {
    key        : "merchants:applications:read",
    module     : "merchants",
    description: "View merchant applications, submitted documents, and applicant details",
  },
  {
    key        : "merchants:applications:review",
    module     : "merchants",
    description: "Mark a submitted merchant application as under review (no decision yet)",
  },
  {
    key        : "merchants:applications:approve",
    module     : "merchants",
    description: "Approve a merchant application and create the merchant account automatically",
  },
  {
    key        : "merchants:applications:reject",
    module     : "merchants",
    description: "Reject a merchant application and notify the applicant with a reason",
  },
  {
    key        : "merchants:applications:claim",
    module     : "merchants",
    description: "Claim an unassigned merchant application as its current reviewer",
  },
  {
    key        : "merchants:applications:reassign",
    module     : "merchants",
    description: "Reassign a merchant application from its current reviewer to another eligible reviewer",
  },
  {
    key        : "merchants:applications:escalate",
    module     : "merchants",
    description: "Escalate a merchant application for higher-level attention",
  },
  {
    key        : "merchants:applications:receive_escalation",
    module     : "merchants",
    description: "Receive and act on merchant applications escalated by other reviewers",
  },
  {
    key        : "merchants:reviewers:manage_availability",
    module     : "merchants",
    description: "Change another admin's merchant-application review availability",
  },
  {
    key        : "merchants:documents:view",
    module     : "merchants",
    description: "Generate signed preview URLs to view merchant documents in-browser",
  },
  {
    key        : "merchants:profiles:read",
    module     : "merchants",
    description: "View merchant public profiles, including profiles flagged for review",
  },
  {
    key        : "merchants:profiles:moderate",
    module     : "merchants",
    description: "Approve or reject a flagged merchant public profile, including force-unpublishing a rejected one",
  },
  {
    key        : "merchants:meals:read",
    module     : "merchants",
    description: "View merchant meals, including ones flagged for review",
  },
  {
    key        : "merchants:meals:moderate",
    module     : "merchants",
    description: "Review meals: approve or send back a dish or option group, hide or unhide a listing, escalate and resolve",
  },
  {
    key        : "merchants:meals:enforce",
    module     : "merchants",
    description: "Enforce on meals: suspend, reinstate, ban or unban a dish, and suspend or reinstate a listing",
  },
  {
    key        : "merchants:outlets:read",
    module     : "merchants",
    description: "View merchant outlets, including ones flagged for review",
  },
  {
    key        : "merchants:outlets:moderate",
    module     : "merchants",
    description: "Approve/reject a flagged outlet, and suspend, reinstate, ban, or unban an outlet independently of its merchant account",
  },
  {
    key        : "merchants:outlets:inspect",
    module     : "merchants",
    description: "Schedule and conduct physical premises inspections of an outlet (the meal-plan-eligibility gate)",
  },

  // ── Finance ───────────────────────────────────────────────────────────────
  {
    key        : "finance:transactions:read",
    module     : "finance",
    description: "View the full transaction ledger across all merchants and orders",
  },
  {
    key        : "finance:payouts:read",
    module     : "finance",
    description: "View the payout queue, payout history, and individual payout details",
  },
  {
    key        : "finance:payouts:approve",
    module     : "finance",
    description: "Approve individual or batch merchant payouts for processing",
  },
  {
    key        : "finance:payouts:reverse",
    module     : "finance",
    description: "Reverse an already-approved payout (requires audit reason)",
  },
  {
    key        : "finance:discounts:read",
    module     : "finance",
    description: "View active and historical discount campaigns and redemption stats",
  },
  {
    key        : "finance:discounts:create",
    module     : "finance",
    description: "Create new discount campaigns with rules, limits, and expiry",
  },
  {
    key        : "finance:discounts:deactivate",
    module     : "finance",
    description: "Deactivate a running discount campaign before its natural expiry",
  },
  {
    key        : "finance:payment_methods:read",
    module     : "finance",
    description: "View the global payment-method catalog and per-country payment gateway configuration",
  },
  {
    key        : "finance:payment_methods:manage",
    module     : "finance",
    description: "Create/edit the global payment-method catalog and configure/activate/deactivate per-country payment gateways (customer collection and merchant payout)",
  },
  {
    key        : "finance:configuration:read",
    module     : "finance",
    description: "View the currency reference table and the payment-provider catalog (Flutterwave, Stripe, …) with their declared capabilities and status",
  },
  {
    key        : "finance:configuration:manage",
    module     : "finance",
    description: "Create/edit currencies and the payment-provider catalog, and activate/deactivate them (global scope only)",
  },
  {
    key        : "finance:tax:read",
    module     : "finance",
    description: "View the tax-category catalog and a country's tax position — how prices are quoted, who remits, and every rate on the books",
  },
  {
    key        : "marketing:promotions:read",
    module     : "marketing",
    description: "View storefront hero promotions and their scheduling",
  },
  {
    key        : "marketing:promotions:manage",
    module     : "marketing",
    description: "Create and edit storefront hero promotions, including their imagery, within your own scope",
  },
  {
    key        : "marketing:promotions:publish",
    module     : "marketing",
    description: "Publish, schedule or withdraw a hero promotion — what customers actually see",
  },
  {
    key        : "finance:tax:manage",
    module     : "finance",
    description: "Set a country's tax position and rates (own country), and create/edit the global tax-category catalog (global scope only)",
  },
  {
    key        : "finance:reports:read",
    module     : "finance",
    description: "View financial reports, revenue dashboards, and summary statistics",
  },
  {
    key        : "finance:reports:export",
    module     : "finance",
    description: "Export financial reports as CSV or PDF for accounting or compliance",
  },

  // ── Customers ─────────────────────────────────────────────────────────────
  {
    key        : "customers:profiles:read",
    module     : "customers",
    description: "View customer profiles, delivery addresses, and account history",
  },
  {
    key        : "customers:orders:read",
    module     : "customers",
    description: "View customer order history and individual order details",
  },
  {
    key        : "customers:orders:refund",
    module     : "customers",
    description: "Issue a full or partial refund on a customer order",
  },
  {
    key        : "customers:accounts:suspend",
    module     : "customers",
    description: "Suspend a customer account for policy violations or abuse",
  },
  {
    key        : "customers:accounts:reinstate",
    module     : "customers",
    description: "Reinstate a suspended customer account",
  },

  // ── Orders ────────────────────────────────────────────────────────────────
  {
    key        : "orders:all:read",
    module     : "orders",
    description: "View order details across all modules (merchants, customers, couriers)",
  },

  // ── Couriers ──────────────────────────────────────────────────────────────
  {
    key        : "couriers:profiles:read",
    module     : "couriers",
    description: "View courier profiles, ratings, and delivery history",
  },
  {
    key        : "couriers:applications:approve",
    module     : "couriers",
    description: "Approve or reject courier applications after document review",
  },
  {
    key        : "couriers:deliveries:assign",
    module     : "couriers",
    description: "Manually reassign an active delivery to a different courier",
  },
  {
    key        : "couriers:accounts:suspend",
    module     : "couriers",
    description: "Suspend a courier account for policy violations or safety issues",
  },
  {
    key        : "couriers:accounts:reinstate",
    module     : "couriers",
    description: "Reinstate a suspended courier account",
  },

  // ── Admin Users (Identity module) ─────────────────────────────────────────
  {
    key        : "admin_users:profiles:read",
    module     : "admin_users",
    description: "View admin user profiles, roles, permissions, and scope within assigned country",
  },
  {
    key        : "admin_users:profiles:update",
    module     : "admin_users",
    description: "Edit an administrator's name and employee ID within your scope (never their email)",
  },
  {
    key        : "admin_users:accounts:create",
    module     : "admin_users",
    description: "Create a new admin user record (does not send invitation — separate step)",
  },
  {
    key        : "admin_users:invitations:send",
    module     : "admin_users",
    description: "Send or resend a Clerk invitation to a created admin user",
  },
  {
    key        : "admin_users:permissions:manage",
    module     : "admin_users",
    description: "Ordinary delegation: grant or revoke, within a user's role pool and your scope, only permissions you hold yourself",
  },
  {
    key        : "admin_users:permissions:recover",
    module     : "admin_users",
    description: "Recovery and bootstrap: assign or revoke ANY permission in another department's role pool (held or not) for an administrator inside your scope — to set up a department's first lead or restore one. Never for your own account, super admins, or roles that can themselves hold this permission",
  },
  {
    key        : "admin_users:accounts:suspend",
    module     : "admin_users",
    description: "Suspend an active admin user account and revoke dashboard access",
  },
  {
    key        : "admin_users:accounts:reinstate",
    module     : "admin_users",
    description: "Reinstate a suspended admin user account",
  },
  {
    key        : "admin_users:accounts:deactivate",
    module     : "admin_users",
    description: "Permanently deactivate an admin user account (offboarding)",
  },
  {
    key        : "admin_users:roles:assign",
    module     : "admin_users",
    description: "Change an admin user's role (resets permission pool ceiling)",
  },
  {
    key        : "admin_users:accounts:manage_availability",
    module     : "admin_users",
    description: "Mark another admin user as unavailable (e.g. on leave) or available again, with a time frame",
  },

  // ── Audit & Settings ──────────────────────────────────────────────────────
  {
    key        : "audit_logs:all:read",
    module     : "audit_logs",
    description: "View and search the audit log for all admin actions within assigned scope",
  },
  {
    key        : "settings:geography:read",
    module     : "settings",
    description: "View system geography settings (countries, cities, service areas)",
  },
  {
    key        : "settings:geography:write",
    module     : "settings",
    description: "Create and update geography settings (countries, cities, service areas)",
  },
  {
    key        : "settings:documents:read",
    module     : "settings",
    description: "View document type configurations per country and merchant type",
  },
  {
    key        : "settings:documents:write",
    module     : "settings",
    description: "Create and update document type requirements for onboarding",
  },
  {
    key        : "settings:merchant_types:read",
    module     : "settings",
    description: "View merchant type definitions and their country availability",
  },
  {
    key        : "settings:merchant_types:write",
    module     : "settings",
    description: "Create merchant types and manage their availability per country",
  },
  {
    key        : "settings:food_tags:read",
    module     : "settings",
    description: "View the cuisine and dietary-tag catalogs and their country availability",
  },
  {
    key        : "settings:food_tags:write",
    module     : "settings",
    description: "Create cuisines and dietary tags (global scope) and enable them per country",
  },
  {
    key        : "settings:action_reasons:write",
    module     : "settings",
    description: "Create and update standardized reason codes used for application review and account actions",
  },
  {
    key        : "settings:zones:read",
    module     : "settings",
    description: "View operational zones within a city (boundaries, capability level, operational status)",
  },
  {
    key        : "settings:zones:write",
    module     : "settings",
    description: "Draw, adjust, retire, and pause/resume operational zones within cities in your scope",
  },
  {
    key        : "settings:zones:set_level",
    module     : "settings",
    description: "Promote or demote a zone's capability level (e.g. enable meal plans in a zone) — the strategic launch decision, separate from routine zone editing",
  },
  {
    key        : "settings:zones:receive_alert",
    module     : "settings",
    description: "Receive an in-app notification (and email, for country/city-scoped admins) when a zone in your scope is suspended, retired, reactivated, or has its capability level changed",
  },
] as const

export type PermissionKey = typeof PERMISSIONS[number]["key"]
export const ALL_PERMISSION_KEYS: PermissionKey[] = PERMISSIONS.map((p) => p.key)