/* 
  * packages/types/src/enums/admin.ts
  * All permission keys now follow: module:submodule:action
  * This makes every key self-describing without needing context.
*/
export const AdminPermissions = {
  //* Merchants — accounts
  MERCHANTS_ACCOUNTS_READ      : "merchants:accounts:read",
  MERCHANTS_ACCOUNTS_CREATE    : "merchants:accounts:create",
  MERCHANTS_ACCOUNTS_SUSPEND   : "merchants:accounts:suspend",
  MERCHANTS_ACCOUNTS_REINSTATE : "merchants:accounts:reinstate",
  MERCHANTS_ACCOUNTS_BAN       : "merchants:accounts:ban",
  MERCHANTS_ACCOUNTS_EXPORT    : "merchants:accounts:export",
  /*
    * Waive/un-waive a compliance issue and notify a merchant about one —
    * distinct from ACCOUNTS_SUSPEND itself because granting a waiver is
    * its own auditable judgment call, not implied by general suspend access.
    * (Kept under the "accounts" submodule for historical reasons — it
    * predates the "compliance" submodule below by one turn; the newer
    * compliance:* keys are the more correct home going forward.)
  */
  MERCHANTS_ACCOUNTS_COMPLIANCE_MANAGE: "merchants:accounts:compliance_manage",

  //* Merchants — compliance case workflow
  MERCHANTS_COMPLIANCE_READ              : "merchants:compliance:read",
  MERCHANTS_COMPLIANCE_CLAIM             : "merchants:compliance:claim",
  MERCHANTS_COMPLIANCE_ESCALATE          : "merchants:compliance:escalate",
  /*
    * Supervisory hand-off — reassigns a case directly (no claim step for
    * the target, same convention as MERCHANTS_APPLICATIONS_REASSIGN). Does
    * NOT require being the current owner — mirrors reassignApplication,
    * which is deliberately an override permission, not an ownership action.
  */
  MERCHANTS_COMPLIANCE_REASSIGN          : "merchants:compliance:reassign",
  // Distinct from ESCALATE, same relationship as APPLICATIONS_RECEIVE_ESCALATION
  // has to APPLICATIONS_ESCALATE — granted individually to whoever
  // compliance escalations should route to. Additionally, claiming from
  // the escalation pool requires the claimant be country-scoped to the
  // merchant's own country — a global-scoped holder of this permission still
  // cannot claim (see claimEscalatedComplianceCase) — compliance
  // follow-up deliberately stays with the local country team, unlike the
  // applications escalation pool.
  MERCHANTS_COMPLIANCE_RECEIVE_ESCALATION: "merchants:compliance:receive_escalation",

  // Individually granted, same pattern as RECEIVE_ESCALATION — who gets an
  // in-app AdminNotification when a case sits OPEN (unclaimed) for
  // COMPLIANCE_CASE_STALE_NOTIFY_HOURS. Deliberately narrower than "every
  // merchant_ops admin": only country-scoped holders of this specific
  // permission, for their own country's cases (see compliance-case-sync.job.ts).
  MERCHANTS_COMPLIANCE_RECEIVE_STALE_ALERT: "merchants:compliance:receive_stale_alert",

  // Manually verify/reject a merchant's payout (bank/mobile-money/wallet)
  // account — see Roadmap Phase 1 in CLAUDE.md. addPayoutAccount always
  // creates a PENDING account; nothing else in the system ever moves it
  // to VERIFIED, so without this a merchant can never actually get paid.
  MERCHANTS_PAYOUT_ACCOUNTS_MANAGE: "merchants:payout_accounts:manage",
  //* Payout-account review workflow — same claim/escalate/reassign shape as
  //* MERCHANTS_APPEALS_*. A payout decision moves real money, so it gets the
  //* same ordering guarantees an application review has.
  MERCHANTS_PAYOUT_ACCOUNTS_CLAIM   : "merchants:payout_accounts:claim",
  MERCHANTS_PAYOUT_ACCOUNTS_ESCALATE: "merchants:payout_accounts:escalate",
  MERCHANTS_PAYOUT_ACCOUNTS_REASSIGN: "merchants:payout_accounts:reassign",
  MERCHANTS_PAYOUT_ACCOUNTS_RECEIVE_ESCALATION: "merchants:payout_accounts:receive_escalation",

  // Change a merchant's commission rate — always writes a
  // MerchantCommissionRateHistory row alongside the live value (Roadmap
  // Phase 2, CLAUDE.md).
  MERCHANTS_ACCOUNTS_COMMISSION_MANAGE: "merchants:accounts:commission_manage",

  // ── Merchants — appeals ─────────────────────────────────────────────────────
  // Formal appeal/dispute log against a rejected application, a
  // suspension, or a ban (Roadmap VM-P1-04, CLAUDE.md) — admin-side only,
  // logged on behalf of a merchant who raised it through another channel.
  // Brought to claim/escalate/reassign parity with compliance/applications
  // in a 2026-08-28 rework (see MerchantAppeal in schema.prisma) — READ/
  // MANAGE alone is no longer the whole picture; MANAGE now specifically
  // gates logging a new appeal and resolving one you already hold the
  // claim on (resolveAppeal enforces ownership, same as compliance's
  // assertClaimedByActor).
  MERCHANTS_APPEALS_READ  : "merchants:appeals:read",
  MERCHANTS_APPEALS_MANAGE: "merchants:appeals:manage",
  MERCHANTS_APPEALS_CLAIM : "merchants:appeals:claim",
  MERCHANTS_APPEALS_ESCALATE: "merchants:appeals:escalate",
  // Supervisory hand-off — reassigns an appeal directly (no claim step for
  // the target), same convention as MERCHANTS_COMPLIANCE_REASSIGN. Does NOT
  // require being the current owner.
  MERCHANTS_APPEALS_REASSIGN: "merchants:appeals:reassign",
  // Distinct from ESCALATE — granted individually to whoever appeal
  // escalations should route to. Claiming from the escalation pool
  // additionally requires the claimant be country-scoped to the appeal's
  // own country, same rule as MERCHANTS_COMPLIANCE_RECEIVE_ESCALATION.
  MERCHANTS_APPEALS_RECEIVE_ESCALATION: "merchants:appeals:receive_escalation",
  // Individually granted, same pattern as compliance's RECEIVE_STALE_ALERT
  // — who gets an in-app AdminNotification when an appeal sits OPEN
  // (unclaimed) past APPEAL_STALE_NOTIFY_HOURS.
  MERCHANTS_APPEALS_RECEIVE_STALE_ALERT: "merchants:appeals:receive_stale_alert",

  // ── Merchants — applications ───────────────────────────────────────────────
  MERCHANTS_APPLICATIONS_READ     : "merchants:applications:read",
  MERCHANTS_APPLICATIONS_REVIEW   : "merchants:applications:review",
  MERCHANTS_APPLICATIONS_APPROVE  : "merchants:applications:approve",
  MERCHANTS_APPLICATIONS_REJECT   : "merchants:applications:reject",
  MERCHANTS_APPLICATIONS_CLAIM    : "merchants:applications:claim",
  MERCHANTS_APPLICATIONS_REASSIGN : "merchants:applications:reassign",
  MERCHANTS_APPLICATIONS_ESCALATE : "merchants:applications:escalate",
  // Distinct from ESCALATE (which anyone in merchant_ops can do) — this is
  // granted individually to the senior reviewers escalations get routed
  // to, so an application in the open escalation pool can only be picked
  // up by someone actually meant to handle escalations, and the admin
  // who escalated it can never claim/reassign it back to themselves.
  MERCHANTS_APPLICATIONS_RECEIVE_ESCALATION: "merchants:applications:receive_escalation",
  // The second of the two people a high-risk approval needs, and approving
  // without a non-critical requirement (justified and recorded). The Go
  // backend decides both (merchant PLAN 2.2).
  MERCHANTS_APPLICATIONS_APPROVE_HIGH_RISK: "merchants:applications:approve_high_risk",
  MERCHANTS_APPLICATIONS_OVERRIDE: "merchants:applications:override_requirements",

  // ── Merchants — outlet applications ────────────────────────────────────────
  // Their own queue: reviewing merchants does not imply reviewing outlets.
  MERCHANTS_OUTLET_APPLICATIONS_READ     : "merchants:outlet_applications:read",
  MERCHANTS_OUTLET_APPLICATIONS_REVIEW   : "merchants:outlet_applications:review",
  MERCHANTS_OUTLET_APPLICATIONS_APPROVE  : "merchants:outlet_applications:approve",
  MERCHANTS_OUTLET_APPLICATIONS_REJECT   : "merchants:outlet_applications:reject",
  MERCHANTS_OUTLET_APPLICATIONS_CLAIM    : "merchants:outlet_applications:claim",
  MERCHANTS_OUTLET_APPLICATIONS_REASSIGN : "merchants:outlet_applications:reassign",
  MERCHANTS_OUTLET_APPLICATIONS_ESCALATE : "merchants:outlet_applications:escalate",
  MERCHANTS_OUTLET_APPLICATIONS_RECEIVE_ESCALATION: "merchants:outlet_applications:receive_escalation",
  MERCHANTS_OUTLET_APPLICATIONS_APPROVE_HIGH_RISK : "merchants:outlet_applications:approve_high_risk",
  MERCHANTS_OUTLET_APPLICATIONS_OVERRIDE : "merchants:outlet_applications:override_requirements",

  // ── Merchants — reviewers ───────────────────────────────────────────────────
  MERCHANTS_REVIEWERS_MANAGE_AVAILABILITY: "merchants:reviewers:manage_availability",

  // ── Merchants — documents ──────────────────────────────────────────────────
  MERCHANTS_DOCUMENTS_VIEW      : "merchants:documents:view",
  //* Deciding is its own capability: VIEW alone opens a document and no more.
  MERCHANTS_DOCUMENTS_REVIEW    : "merchants:documents:review",
  MERCHANTS_INSPECTIONS_WAIVE   : "merchants:inspections:waive",
  MERCHANTS_APPLICATIONS_REEVALUATE_REQUIREMENTS: "merchants:applications:reevaluate_requirements",

  // ── Merchants — public profiles ────────────────────────────────────────────
  // Profanity/impersonation moderation queue for MerchantProfile — mirrors
  // MERCHANTS_APPEALS_*'s simplicity (no claim/escalate machinery, direct
  // approve/reject) since profile-moderation volume doesn't justify it
  // either. See ProfileReviewStatus in schema.prisma.
  MERCHANTS_PROFILES_READ    : "merchants:profiles:read",
  MERCHANTS_PROFILES_MODERATE: "merchants:profiles:moderate",

  // ── Merchants — outlets ─────────────────────────────────────────────────────
  // Admin-side moderation of a merchant's outlets (locations) — review a
  // merchant-flagged outlet (approve/reject-with-reason), and suspend/
  // reinstate/ban/unban one independently of the merchant account itself.
  // Deliberately one MODERATE permission covering all of that (not split
  // like MERCHANTS_ACCOUNTS_SUSPEND/REINSTATE/BAN) — a single outlet action
  // is lower-stakes than a whole-account action, same simplicity tier as
  // MERCHANTS_APPEALS_MANAGE/MERCHANTS_PROFILES_MODERATE.
  //* Merchant-authored menu content. Separate from outlets because a dish is
  //* merchant-owned catalog, not a location — see MenuItem vs Meal.
  MERCHANTS_MEALS_READ      : "merchants:meals:read",
  //* REVIEW vs ENFORCEMENT (RBAC Meals): moderate is the content verdict —
  //* approve / send back a dish or option group, hide / unhide a listing,
  //* escalate and resolve. enforce is the marketplace sanction — suspend,
  //* reinstate, ban and unban a dish, and suspend / reinstate a listing — so a
  //* reviewer can be trusted with verdicts without the power to ban.
  MERCHANTS_MEALS_MODERATE  : "merchants:meals:moderate",
  MERCHANTS_MEALS_ENFORCE   : "merchants:meals:enforce",
  MERCHANTS_OUTLETS_READ    : "merchants:outlets:read",
  MERCHANTS_OUTLETS_MODERATE: "merchants:outlets:moderate",
  // Schedule and conduct physical premises inspections of an outlet (the
  // meal-plan-eligibility gate — see OutletInspection). Separate from
  // MODERATE: an inspection is a field/ops-team task, not a moderation call,
  // and a country may want a dedicated inspector role that can't suspend.
  MERCHANTS_OUTLETS_INSPECT : "merchants:outlets:inspect",

  // ── Finance ──────────────────────────────────────────────────────────────
  FINANCE_TRANSACTIONS_READ    : "finance:transactions:read",
  FINANCE_PAYOUTS_READ         : "finance:payouts:read",
  FINANCE_PAYOUTS_APPROVE      : "finance:payouts:approve",
  FINANCE_PAYOUTS_REVERSE      : "finance:payouts:reverse",
  FINANCE_DISCOUNTS_READ       : "finance:discounts:read",
  FINANCE_DISCOUNTS_CREATE     : "finance:discounts:create",
  FINANCE_DISCOUNTS_DEACTIVATE : "finance:discounts:deactivate",
  FINANCE_REPORTS_READ         : "finance:reports:read",
  FINANCE_REPORTS_EXPORT       : "finance:reports:export",
  // Global payment-gateway catalog (PaymentMethod) + per-country config
  // (CountryPaymentMethod — INBOUND for customer payments, OUTBOUND for
  // merchant payouts). Deliberately global-scope-only, unlike most finance
  // keys above (which are naturally country-scoped operational work) —
  // this is platform-wide financial infrastructure, same governance tier
  // as MerchantType (see admin.paymentMethod.service.ts's assertGlobalScope).
  FINANCE_PAYMENT_METHODS_READ  : "finance:payment_methods:read",
  FINANCE_PAYMENT_METHODS_MANAGE: "finance:payment_methods:manage",
  // Finance Phase 1A — platform financial configuration foundation:
  // the Currency reference table + the PaymentProvider catalog (provider
  // implementations the platform knows how to talk to + their declared
  // capabilities). READ is scope-filtered; MANAGE additionally requires
  // GLOBAL scope (assertGlobalFinanceScope) — this is platform-wide
  // financial infrastructure, same governance tier as
  // FINANCE_PAYMENT_METHODS_* and MerchantType. Later phases
  // (CountryFinancialConfig, CountryProviderAccount) reuse this same pair.
  FINANCE_CONFIGURATION_READ  : "finance:configuration:read",
  FINANCE_CONFIGURATION_MANAGE: "finance:configuration:manage",
  // Consumption tax — the tax module (apps/backend/src/modules/tax), which is
  // deliberately NOT part of finance: finance owns payment rails, tax is its
  // own bounded context. Kept in the `finance:` namespace because tax IS
  // financial configuration and the catalog groups by domain, but its own
  // pair, so provider access and tax access are granted independently.
  // READ is scope-filtered. MANAGE covers both levels and the SCOPE rule is
  // what separates them: the category CATALOG (what distinctions the platform
  // can express) requires GLOBAL scope, while a country's own RATES and tax
  // position need only own-country scope — a statutory rate is that country's
  // finance admin's record. Market tier is refused for both.
  FINANCE_TAX_READ  : "finance:tax:read",
  FINANCE_TAX_MANAGE: "finance:tax:manage",

  // ── Marketing ─────────────────────────────────────────────────────────────
  // Storefront hero promotions, scoped MARKET -> COUNTRY -> GLOBAL. Its own
  // namespace rather than borrowing a merchant or finance key: this is
  // customer-facing merchandising, and the people who write it are not
  // necessarily the people who approve merchants or set tax rates.
  //
  // Scope is enforced per call in the service, not by the permission:
  //   - a GLOBAL promotion requires GLOBAL admin scope;
  //   - a COUNTRY promotion requires GLOBAL or COUNTRY scope of that country;
  //   - a MARKET promotion requires GLOBAL, COUNTRY of its country, or MARKET
  //     scope of exactly that marketplace area.
  MARKETING_PROMOTIONS_READ   : "marketing:promotions:read",
  MARKETING_PROMOTIONS_MANAGE : "marketing:promotions:manage",
  MARKETING_PROMOTIONS_PUBLISH: "marketing:promotions:publish",

  // ── Customers ─────────────────────────────────────────────────────────────
  CUSTOMERS_PROFILES_READ     : "customers:profiles:read",
  CUSTOMERS_ORDERS_READ       : "customers:orders:read",
  CUSTOMERS_ORDERS_REFUND     : "customers:orders:refund",
  CUSTOMERS_ACCOUNTS_SUSPEND  : "customers:accounts:suspend",
  CUSTOMERS_ACCOUNTS_REINSTATE: "customers:accounts:reinstate",
  CUSTOMERS_ACCOUNTS_CLOSE    : "customers:accounts:close",

  // ── Orders ────────────────────────────────────────────────────────────────
  ORDERS_ALL_READ             : "orders:all:read",

  // ── Couriers ─────────────────────────────────────────────────────────────
  COURIERS_PROFILES_READ      : "couriers:profiles:read",
  COURIERS_APPLICATIONS_APPROVE: "couriers:applications:approve",
  COURIERS_DELIVERIES_ASSIGN  : "couriers:deliveries:assign",
  COURIERS_ACCOUNTS_SUSPEND   : "couriers:accounts:suspend",
  COURIERS_ACCOUNTS_REINSTATE : "couriers:accounts:reinstate",

  // ── Admin users (identity module) ─────────────────────────────────────────
  ADMIN_USERS_PROFILES_READ      : "admin_users:profiles:read",
  ADMIN_USERS_PROFILES_UPDATE    : "admin_users:profiles:update",
  ADMIN_USERS_ACCOUNTS_CREATE    : "admin_users:accounts:create",
  ADMIN_USERS_INVITATIONS_SEND   : "admin_users:invitations:send",
  ADMIN_USERS_PERMISSIONS_MANAGE : "admin_users:permissions:manage",
  /** Recovery / bootstrap: assign any key of another department's role pool,
   *  held or not, within scope. Distinct from ordinary delegation (MANAGE). */
  ADMIN_USERS_PERMISSIONS_RECOVER: "admin_users:permissions:recover",
  ADMIN_USERS_ACCOUNTS_SUSPEND   : "admin_users:accounts:suspend",
  ADMIN_USERS_ACCOUNTS_REINSTATE : "admin_users:accounts:reinstate",
  ADMIN_USERS_ACCOUNTS_DEACTIVATE: "admin_users:accounts:deactivate",
  ADMIN_USERS_ROLES_ASSIGN       : "admin_users:roles:assign",
  ADMIN_USERS_ACCOUNTS_MANAGE_AVAILABILITY: "admin_users:accounts:manage_availability",

  // ── Audit & settings ──────────────────────────────────────────────────────
  AUDIT_LOGS_ALL_READ        : "audit_logs:all:read",
  SETTINGS_GEOGRAPHY_READ    : "settings:geography:read",
  SETTINGS_GEOGRAPHY_WRITE   : "settings:geography:write",
  SETTINGS_DOCUMENTS_READ    : "settings:documents:read",
  SETTINGS_DOCUMENTS_WRITE   : "settings:documents:write",
  /** Loosening or ending what the law requires; also needs SETTINGS_DOCUMENTS_WRITE. */
  SETTINGS_DOCUMENTS_LEGAL_POLICY: "settings:documents:legal_policy",
  SETTINGS_MERCHANT_TYPES_READ : "settings:merchant_types:read",
  SETTINGS_MERCHANT_TYPES_WRITE: "settings:merchant_types:write",
  //* Cuisines + dietary tags — the food taxonomy a merchant picks from. ONE
  //* pair covers both catalogs: they are created, suspended and enabled per
  //* country by the same admin in the same screen, so splitting them would be
  //* two permissions that are always granted together.
  //*
  //* WRITE means different things at different scopes, and the service (not
  //* the route) is what separates them: creating or editing a catalog entry
  //* requires GLOBAL scope (assertGlobalScope), while switching an entry on or
  //* off for a country requires only that the country is in the actor's scope
  //* (assertCountryInScope). That is what lets a country-scoped merchant_ops
  //* admin curate their own market without being able to invent new global
  //* vocabulary — exactly the split MerchantType already implements.
  SETTINGS_FOOD_TAGS_READ    : "settings:food_tags:read",
  SETTINGS_FOOD_TAGS_WRITE   : "settings:food_tags:write",
  /** Approving a country's allergen list, naming the law or guidance behind it.
   *  Editing the lists is SETTINGS_FOOD_TAGS_WRITE. */
  SETTINGS_ALLERGENS_APPROVE : "settings:allergens:approve",
  SETTINGS_ACTION_REASONS_WRITE: "settings:action_reasons:write",
  // Operating formats (restaurant, cloud kitchen, …): the catalog is GLOBAL,
  // a country admin switches a format on or off for its country.
  SETTINGS_OPERATING_FORMATS_READ  : "settings:operating_formats:read",
  SETTINGS_OPERATING_FORMATS_MANAGE: "settings:operating_formats:manage",
  // What an outlet needs before it is activated, per country, city, business
  // type and operating format (merchant Part 4; the Go backend's routes).
  SETTINGS_OUTLET_READINESS_READ  : "settings:outlet_readiness:read",
  SETTINGS_OUTLET_READINESS_MANAGE: "settings:outlet_readiness:manage",

  // ── Settings — operational zones ─────────────────────────────────────────
  // Operational zones (the Go backend's geography module, Go ADR-0003 §2.5,
  // §7): read and write them inside a marketplace area. settings:zones:set_level
  // was retired in geography slice 12 with the legacy Zone routes; activation
  // and capabilities are SETTINGS_ZONES_SET_CAPABILITIES below.
  SETTINGS_ZONES_READ      : "settings:zones:read",
  SETTINGS_ZONES_WRITE     : "settings:zones:write",
  // Receive an alert when an operational zone in your scope changes. Kept for
  // a future consumer of the Geography outbox events (Go ADR-0003 §9): nothing
  // sends one since the legacy zone routes were removed (slice 12).
  SETTINGS_ZONES_RECEIVE_ALERT : "settings:zones:receive_alert",
  // Geography slice 5 (Go ADR-0003 §7, decision 14): zone activation and
  // capability switches (replaces SET_LEVEL with the old zone routes), and
  // geographic restrictions. In the catalog now; their routes come in
  // geography slices 6 and 7.
  SETTINGS_ZONES_SET_CAPABILITIES: "settings:zones:set_capabilities",
  SETTINGS_RESTRICTIONS_READ     : "settings:restrictions:read",
  SETTINGS_RESTRICTIONS_WRITE    : "settings:restrictions:write",
} as const

export type AdminPermissionKey = typeof AdminPermissions[keyof typeof AdminPermissions]

// ─── Role names (unchanged) ────────────────────────────────────────────────

export const AdminRoleNames = {
  SUPER_ADMIN      : "super_admin",
  IDENTITY_ADMIN   : "identity_admin",
  OPERATIONS_ADMIN : "operations_admin",
  FINANCE          : "finance",
  MERCHANT_OPS       : "merchant_ops",
  CUSTOMER_CARE    : "customer_care",
  COURIER_OPS      : "courier_ops",
} as const

export type AdminRoleName = typeof AdminRoleNames[keyof typeof AdminRoleNames]

export const AdminUserStatus = {
  pending     : "pending",
  invited     : "invited",
  active      : "active",
  suspended   : "suspended",
  deactivated : "deactivated",
} as const

export type AdminUserStatus = typeof AdminUserStatus[keyof typeof AdminUserStatus]

export enum AdminScopeType {
  GLOBAL  = "GLOBAL",
  COUNTRY = "COUNTRY",
  MARKET  = "MARKET",
}

//* Review-workload availability — independent of AdminUserStatus/isActive.
export const AdminReviewAvailability = {
  AVAILABLE  : "AVAILABLE",
  UNAVAILABLE: "UNAVAILABLE",
} as const

export type AdminReviewAvailability = typeof AdminReviewAvailability[keyof typeof AdminReviewAvailability]