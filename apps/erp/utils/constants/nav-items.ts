import {
  ClipboardList,
  MapPinned,
  OctagonX,
  BookOpen,
  CalendarClock,
  LocateFixed,
  MapPinOff,
  KeyRound,
  ListChecks,
  Megaphone,
  LayoutDashboard,
  ShoppingBag,
  Store,
  Users,
  Truck,
  HeadphonesIcon,
  Landmark,
  Settings,
  UtensilsCrossed,
  Utensils,
  Leaf,
  BarChart3,
  Star,
  type LucideIcon,
  Building2,
  Flag,
  FileCheck2,
  FileText,
  FileClock,
  Briefcase,
  Tag,
  Power,
  TrendingUp,
  UserPlus,
  UserCog,
  History,
  PieChart,
  ShieldAlert,
  Scale,
  CreditCard,
  UserCheck,
  MapPin,
  Plug,
  ClipboardCheck,
  Receipt,
  Layers,
  CirclePlus,
  Shapes,
  Soup,
  WheatOff,
  BadgePercent,
} from "lucide-react"
import { AdminPermissions, type AdminPermissionKey } from "@repo/types/admin-app"
import { REASON_READERS } from "@/lib/reasons"

export interface NavItem {
  label: string
  href: string
  icon: LucideIcon
  badge?: string
  // Shown only to GLOBAL and COUNTRY tiers (an allowlist): a MARKET admin
  // has no country-level work here, so the link is removed rather than
  // shown-then-refused.
  requiresCountryWideTier?: boolean
  // Hidden unless scope tier is GLOBAL — mirrors a hard backend rule
  // (e.g. country activation), not just a permission check.
  requiresGlobalTier?: boolean
  // Hidden unless the signed-in admin holds this permission (EFFECTIVE, from
  // the session). Display only — every route behind it is gated again by the
  // backend; this keeps a link from appearing for someone it would refuse.
  requiredPermission?: AdminPermissionKey
  // Hidden unless the admin holds AT LEAST ONE of these.
  requiredAnyPermission?: AdminPermissionKey[]
}

export interface NavSection {
  title: string
  items: NavItem[]
}

/**
 * navSections — used by SidebarNav.
 * Grouped to match the light theme reference image layout.
 * Section titles are shown in expanded mode, hidden when collapsed.
 * In collapsed mode, items are shown as icon-only with tooltip labels.
 */
export const navSections: NavSection[] = [
  {
    title: "General",
    items: [
      { label: "Overview",   href: "/overview",   icon: LayoutDashboard },
    ],
  },
  {
    // Document types moved under Countries (they're country configuration,
    // not a merchant concept — see /countries/[slug]/documents) — no
    // "Document Types" entry here anymore. Merchant Categories (formerly
    // "Merchant Types") also isn't here — see the section below for why.
    title: "Merchants",
    items: [
      { label: "Home",         href: "/merchants",              icon: Store },
      { label: "Applications", href: "/merchants/applications", icon: FileCheck2, requiredPermission: AdminPermissions.MERCHANTS_APPLICATIONS_READ },
      { label: "Accounts",     href: "/merchants/accounts",     icon: Briefcase },
      // Outlets + Inspections were promoted to their own top-level section —
      // see "Outlets" below. /merchants/outlets and /merchants/inspections still
      // redirect there, so old links keep working.
      { label: "Documents",    href: "/merchants/documents",    icon: FileText,        requiredAnyPermission: [AdminPermissions.MERCHANTS_DOCUMENTS_VIEW, AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW] },
      { label: "Compliance",   href: "/merchants/compliance",   icon: ShieldAlert,     requiredPermission: AdminPermissions.MERCHANTS_COMPLIANCE_READ },
      { label: "Appeals",      href: "/merchants/appeals",      icon: Scale,       requiredPermission: AdminPermissions.MERCHANTS_APPEALS_READ },
      { label: "Offers",       href: "/merchants/discounts",  icon: BadgePercent, requiredPermission: AdminPermissions.FINANCE_DISCOUNTS_READ },
      { label: "Profiles",     href: "/merchants/profiles",     icon: UserCheck,   requiredPermission: AdminPermissions.MERCHANTS_PROFILES_READ },
      // Revenue moved to its own "Finance" section below (CLAUDE.md) —
      // no entry here any more; /merchants/revenue still redirects there.
    ],
  },
  {
    /*
     * Promoted out of Merchants (Phase 2.1). Meals are a marketplace domain of
     * their own: an ITEM is the merchant's reusable definition, a LISTING is one
     * item sold at one outlet, and both are governed here — not a merchant
     * controlled reason library every consequential action draws on).
     */
    title: "Meals",
    items: [
      { label: "Overview", href: "/meals",          icon: LayoutDashboard, requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Listings", href: "/meals/listings", icon: Store,           requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Items",    href: "/meals/dishes",   icon: UtensilsCrossed, requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Option groups", href: "/meals/options", icon: Layers,       requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Add-ons",  href: "/meals/add-ons",  icon: CirclePlus,      requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Menus",    href: "/meals/menus",    icon: BookOpen,        requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Menu names", href: "/meals/names",  icon: Tag,             requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "Scheduled changes", href: "/meals/scheduled", icon: CalendarClock, requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
      { label: "History", href: "/meals/history/items", icon: History, requiredPermission: AdminPermissions.MERCHANTS_MEALS_READ },
    ],
  },
  {
    /*
     * Promoted out of Merchants (2026-09-10). An outlet is a full domain here,
     * not a merchant sub-list: its own detail page, documents, moderation,
     * clearance, inspections, trading status and location. Ops teams work
     * outlet-first, the same reason DoorDash and Uber Eats internal tooling is
     * store-centric — and the Merchants section had grown to seven items.
     *
     * Inspections sits under it rather than beside it: an inspection is
     * entirely about an outlet, so separating them would split one concern
     * across two top-level sections.
     */
    title: "Outlets",
    items: [
      { label: "All outlets",  href: "/outlets",             icon: MapPin,         requiredPermission: AdminPermissions.MERCHANTS_OUTLETS_READ },
      { label: "Applications", href: "/outlets/applications", icon: FileClock,     requiredPermission: AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ },
      { label: "Inspections",  href: "/outlets/inspections", icon: ClipboardCheck, requiredPermission: AdminPermissions.MERCHANTS_OUTLETS_READ },
      { label: "Readiness",    href: "/outlets/readiness",   icon: Power,          requiredPermission: AdminPermissions.SETTINGS_OUTLET_READINESS_READ },
    ],
  },
  {
    /*
     * One section for every admin-curated global vocabulary (2026-09-10).
     *
     * Merchant Categories and Food Tags used to be two separate top-level
     * sections doing the identical job: a global catalog an ops admin owns,
     * with per-country enablement a country admin controls. Two siblings for
     * one concern was clutter, so they merged here.
     *
     * Deliberately NOT nested under Countries: that section is gated on
     * requiresGlobalTier + SETTINGS_GEOGRAPHY_WRITE, which the country-scoped
     * merchant_ops admins who actually curate these lists do not hold — nesting
     * would silently cut off the people who use it most. Gated on read only;
     * creating and editing entries is further restricted to GLOBAL scope
     * inside each page, since the backend enforces that anyway.
     */
    title: "Catalog",
    items: [
      { label: "Merchant categories", href: "/merchant-categories",          icon: Tag,      requiredPermission: AdminPermissions.SETTINGS_MERCHANT_TYPES_READ },
      { label: "Operating formats", href: "/outlets/formats",               icon: Store,    requiredPermission: AdminPermissions.SETTINGS_OPERATING_FORMATS_READ },
      { label: "Cuisines",          href: "/food-tags/cuisines",         icon: Utensils, requiredPermission: AdminPermissions.SETTINGS_FOOD_TAGS_READ },
      { label: "Dietary tags",      href: "/food-tags/dietary-tags",     icon: Leaf,     requiredPermission: AdminPermissions.SETTINGS_FOOD_TAGS_READ },
      { label: "Item types",        href: "/food-tags/item-types",       icon: Shapes,   requiredPermission: AdminPermissions.SETTINGS_FOOD_TAGS_READ },
      { label: "Dish types",        href: "/food-tags/dish-types",       icon: Soup,     requiredPermission: AdminPermissions.SETTINGS_FOOD_TAGS_READ },
      { label: "Allergens",         href: "/food-tags/allergens",        icon: WheatOff, requiredPermission: AdminPermissions.SETTINGS_FOOD_TAGS_READ },
      { label: "Adoption",          href: "/merchant-categories/adoption", icon: PieChart, requiredPermission: AdminPermissions.SETTINGS_MERCHANT_TYPES_READ },
      { label: "Action reasons",    href: "/action-reasons",             icon: ListChecks, requiredAnyPermission: REASON_READERS },
      // Revenue moved under Finance (CLAUDE.md, 2026-08-27) — catalog health
      // (Adoption) stays here, financial reporting moved to where the rest of
      // financial reporting lives. /merchant-categories/revenue still redirects
      // to /finance/merchant-categories.
    ],
  },
  {
    title: "Operations",
    items: [
      { label: "Orders",     href: "/orders",     icon: ShoppingBag },
      { label: "Customers",  href: "/customers",  icon: Users, requiredPermission: AdminPermissions.CUSTOMERS_PROFILES_READ },
      { label: "Meal Plans", href: "/meal-plans", icon: UtensilsCrossed },
      { label: "Deliveries", href: "/deliveries", icon: Truck },
    ],
  },
  {
    // Countries (launch configuration — activation readiness, merchant
    // types, document types) is restricted to super_admin and the
    // (currently global-only) operations_admin role. Every item here
    // gates on SETTINGS_GEOGRAPHY_WRITE — today only those two roles
    // hold it — matching the same permission the backend enforces for
    // every mutation on these pages (see admin.country.routes.ts).
    title: "Countries",
    items: [
      { label: "Home",        href: "/countries",            icon: Flag,       requiresGlobalTier: true, requiredPermission: AdminPermissions.SETTINGS_GEOGRAPHY_WRITE },
      { label: "Launch Queue", href: "/countries/activation",  icon: Power,      requiresGlobalTier: true, requiredPermission: AdminPermissions.SETTINGS_GEOGRAPHY_WRITE },
      // Revenue moved to its own "Finance" section below (CLAUDE.md) —
      // /countries/revenue still redirects there.
    ],
  },
  {
    // Marketplace areas (geography slice 5, served by the Go backend): the
    // markets customers browse. Read-gated so a COUNTRY-scoped admin sees
    // their own country's areas and a MARKET admin its own area, read only;
    // the backend narrows by scope and every action on the pages comes from
    // the server's `actions`.
    title: "Markets",
    items: [
      { label: "Marketplace areas", href: "/geography/markets", icon: MapPinned, requiredPermission: AdminPermissions.SETTINGS_GEOGRAPHY_READ },
      // Geographic restrictions (geography slice 7, Go): where activities are restricted.
      { label: "Restrictions", href: "/geography/restrictions", icon: OctagonX, requiredPermission: AdminPermissions.SETTINGS_RESTRICTIONS_READ },
      // The location check (geography slice 8, Go): what is decided at a point.
      { label: "Check a location", href: "/geography/check", icon: LocateFixed, requiredPermission: AdminPermissions.SETTINGS_GEOGRAPHY_READ },
      // Outlets left outside every authorized area (geography slice 9, Go; decision 7).
      { label: "Outlets outside", href: "/geography/outlets-outside", icon: MapPinOff, requiredPermission: AdminPermissions.SETTINGS_GEOGRAPHY_READ },
    ],
  },
  {
    title: "Cities",
    items: [
      { label: "Home", href: "/cities", icon: Building2 },
    ],
  },
  {
    // New top-level Finance domain (CLAUDE.md) — merges the old
    // /countries/revenue + /merchants/revenue into one section. Gated on
    // FINANCE_REPORTS_READ, which the finance role holds by default and
    // merchant_ops holds only as a pool ceiling (individually grantable to
    // a specific "regulated" merchant_ops admin, never automatic — see
    // loadPermissions.ts) — so this is visible to finance admins and only
    // the specific merchant_ops admins a super_admin/identity_admin has
    // chosen to grant it to, not every merchant_ops admin by default.
    title: "Finance",
    items: [
      { label: "Home",             href: "/finance",                    icon: TrendingUp,  requiredPermission: AdminPermissions.FINANCE_REPORTS_READ },
      { label: "Merchants",          href: "/finance/merchants",             icon: Store,       requiredPermission: AdminPermissions.FINANCE_REPORTS_READ },
      { label: "Outlets",          href: "/finance/outlets",             icon: MapPin,      requiredPermission: AdminPermissions.FINANCE_REPORTS_READ },
      { label: "Merchant Categories", href: "/finance/merchant-categories",  icon: Tag,         requiredPermission: AdminPermissions.FINANCE_REPORTS_READ },
      { label: "Needs Attention",  href: "/finance/needs-attention",     icon: ShieldAlert, requiredPermission: AdminPermissions.FINANCE_REPORTS_READ },
      // The operational verification queue for merchant payout accounts —
      // pending / failed / requires-review / verified / deactivated. Its own
      // permission (finance:payouts:read, held by the finance role); acting
      // on an account reuses merchants:payout_accounts:manage. Country-scoped
      // finance admins only see their own country (enforced backend-side).
      { label: "Merchant Payout Accounts", href: "/finance/payout-accounts", icon: Landmark, requiredPermission: AdminPermissions.FINANCE_PAYOUTS_READ },
      // Payment Gateways moved here from its own top-level section
      // (CLAUDE.md, 2026-08-27) — it's platform financial infrastructure,
      // same domain as everything else in this section, matching how
      // enterprise marketplace ERPs (Uber Eats/DoorDash-style) group
      // payment-gateway configuration under Finance rather than as a
      // standalone module. Global-catalog-vs-per-country split unchanged:
      // this is the global catalog; per-country activation still lives on
      // each country's own /countries/[slug]/payment-methods page (linked
      // from the country launch checklist), which stays under Countries —
      // that page configures a specific country, it isn't itself a global
      // financial-infrastructure catalog.
      { label: "Payment Gateways", href: "/payment-gateways",            icon: CreditCard,  requiredPermission: AdminPermissions.FINANCE_PAYMENT_METHODS_READ },
      // Finance Phase 1A — the payment-provider catalog (Flutterwave,
      // Stripe, …): provider implementations the platform can be wired
      // to + their declared capabilities. Its own permission
      // (finance:configuration:read); mutations are global-scope-only,
      // enforced backend-side.
      { label: "Providers",        href: "/finance/providers",           icon: Plug,        requiredPermission: AdminPermissions.FINANCE_CONFIGURATION_READ },
    ],
  },
  {
    // Tax is its own top-level section rather than a child of Finance,
    // mirroring the backend: it is its own module (apps/backend/src/modules/tax)
    // and its own bounded context. Finance owns payment rails; tax owns what a
    // price MEANS in a market, which every meal in that market depends on.
    //
    // Countries leads because it is the screen an admin actually works in —
    // rates change by law — while the catalog is near-static vocabulary.
    title: "Tax",
    items: [
      { label: "Countries",  href: "/tax/countries",  icon: Receipt, requiredPermission: AdminPermissions.FINANCE_TAX_READ },
      { label: "Categories", href: "/tax/categories", icon: Layers,  requiredPermission: AdminPermissions.FINANCE_TAX_READ },
    ],
  },
  {
    // Marketing is its own top-level section, mirroring the backend: it is its
    // own module (apps/backend/src/modules/marketing) that owns HeroPromotion.
    // It sits after Tax and before Insights because it is configuration an
    // admin sets, not a report they read.
    title: "Marketing",
    items: [
      {
        label: "Hero promotions",
        href: "/marketing",
        icon: Megaphone,
        requiredPermission: AdminPermissions.MARKETING_PROMOTIONS_READ,
      },
    ],
  },
  {
    title: "Insights",
    items: [
      { label: "Analytics",  href: "/analytics",  icon: BarChart3 },
      { label: "Reviews",    href: "/reviews",    icon: Star },
    ],
  },
  {
    title: "Identity & Access",
    items: [
      { label: "Users",  href: "/identity",        icon: UserCog,    requiredPermission: AdminPermissions.ADMIN_USERS_PROFILES_READ },
      { label: "Create", href: "/identity/new",     icon: UserPlus,   requiredPermission: AdminPermissions.ADMIN_USERS_ACCOUNTS_CREATE },
      { label: "Audit",  href: "/identity/audit",   icon: History,    requiredPermission: AdminPermissions.AUDIT_LOGS_ALL_READ },
      // The SHARED delegation workflow: identity admins and department leads
      // alike — anyone holding the management or recovery permission.
      // Only GLOBAL and COUNTRY tiers assign permissions (the backend refuses
      // anyone else), so neither link is offered otherwise, even with a key.
      { label: "Pending setup", href: "/identity/setup", icon: ClipboardList, requiresCountryWideTier: true,
        requiredAnyPermission: [AdminPermissions.ADMIN_USERS_PERMISSIONS_MANAGE, AdminPermissions.ADMIN_USERS_PERMISSIONS_RECOVER] },
      { label: "Permissions", href: "/identity/permissions", icon: KeyRound, requiresCountryWideTier: true,
        requiredAnyPermission: [AdminPermissions.ADMIN_USERS_PERMISSIONS_MANAGE, AdminPermissions.ADMIN_USERS_PERMISSIONS_RECOVER] },
    ],
  },
  {
    title: "Administration",
    items: [
      { label: "Payments",   href: "/payments",   icon: Landmark },
      { label: "Support",    href: "/support",    icon: HeadphonesIcon },
      { label: "Settings",   href: "/settings",   icon: Settings },
    ],
  },
]