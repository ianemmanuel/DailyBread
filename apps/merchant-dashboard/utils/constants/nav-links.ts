import {
  LayoutDashboard,
  ShoppingBag,
  Package,
  CreditCard,
  Salad,
  Rocket,
  SlidersHorizontal,
  LayoutList,
  CalendarClock,
  CirclePlus,
  BadgePercent,
  BookOpen,
  MapPin,
  Store,
  Wallet,
  FileText,
  Users,
  type LucideIcon,
} from 'lucide-react';

export interface NavLink {
  icon : LucideIcon;
  label: string;
  href : string;
  /**
   * Shown only to a member holding ANY of these permission codes (the backend's
   * table). Display only: the server refuses the rest regardless.
   */
  anyOf?: string[];
}

export interface NavGroup {
  /** Stable id — also the key for the group's open/closed state. */
  id   : string;
  title: string;
  links: NavLink[];
}

/*
 * The merchant sidebar: titled groups, in the order a merchant works.
 *
 * Tiers are unchanged from before, and so is every destination:
 *   SETUP        — the "finish getting ready to sell" checklist, shown only
 *                  while the merchant isn't selling-ready (Shopify's setup
 *                  guide, Uber Eats' onboarding checklist). /setup still
 *                  exists for anyone who navigates there.
 *   OPERATIONS   — the live business (dashboard, orders, subscriptions), only
 *                  meaningful once a location can take orders.
 *   MENU / SELL  — authoring, available to any ACTIVE merchant before it sells,
 *                  so a merchant builds their menu while verification runs.
 *   STORE / ACCOUNT — permanent configuration, in both tiers.
 *
 * LOCATIONS moved OUT of Settings into "Store": a location is where food is
 * cooked and sold, the thing meals, menus and selling all hang off — an
 * operational resource, not a preference. Its routes (/outlets/**) are
 * unchanged.
 *
 * Placeholders stay. Orders, Subscriptions, Meal plans and the Dashboard are
 * partly static today on purpose — the links mark where those features land.
 * Do not remove a destination because its page is unfinished.
 */

const SETUP_GROUP: NavGroup = {
  id: 'setup', title: 'Get started',
  links: [{ icon: Rocket, label: 'Setup', href: '/setup' }],
};

const OPERATIONS_GROUP: NavGroup = {
  id: 'operations', title: 'Operations',
  links: [
    { icon: LayoutDashboard, label: 'Dashboard', href: '/dashboard' },
    { icon: ShoppingBag, label: 'Orders', href: '/orders', anyOf: ['orders.manage'] },
    { icon: CreditCard, label: 'Subscriptions', href: '/subscriptions', anyOf: ['orders.manage'] },
  ],
};

const MENU_GROUP: NavGroup = {
  id: 'menu', title: 'Menu',
  links: [
    // Outlet managers and staff reach the items to mark one sold out where they work, not to edit the menu.
    { icon: Salad, label: 'Meals', href: '/meals', anyOf: ['menu.manage', 'listings.availability.manage'] },
    // Named sets of items, with the outlets that serve them and when.
    { icon: BookOpen, label: 'Menus', href: '/menus', anyOf: ['menu.manage'] },
    // Shared by items, so they have pages of their own.
    { icon: SlidersHorizontal, label: 'Options', href: '/meals/options', anyOf: ['menu.manage', 'listings.availability.manage'] },
    { icon: CirclePlus, label: 'Add-ons', href: '/meals/add-ons', anyOf: ['menu.manage', 'listings.availability.manage'] },
    { icon: CalendarClock, label: 'Scheduled changes', href: '/meals/scheduled', anyOf: ['menu.manage'] },
    // Arranging needs the whole menu at once, which the paginated list can't give.
    { icon: LayoutList, label: 'Arrange', href: '/meals/arrange', anyOf: ['menu.manage'] },
  ],
};

const SELL_GROUP: NavGroup = {
  id: 'sell', title: 'Sell',
  links: [
    // A promotion is worked on alongside the dishes, not set once.
    { icon: BadgePercent, label: 'Offers', href: '/offers', anyOf: ['discounts.manage'] },
    { icon: Package, label: 'Meal plans', href: '/meal-plans', anyOf: ['menu.manage'] },
  ],
};

const STORE_GROUP: NavGroup = {
  id: 'store', title: 'Store',
  links: [
    { icon: MapPin, label: 'Locations', href: '/outlets', anyOf: ['outlets.read'] },
    { icon: Store, label: 'Public profile', href: '/settings/profile', anyOf: ['merchant.profile.read'] },
  ],
};

const ACCOUNT_GROUP: NavGroup = {
  id: 'account', title: 'Account',
  links: [
    { icon: Users, label: 'Team', href: '/settings/team', anyOf: ['members.manage'] },
    { icon: Wallet, label: 'Payouts', href: '/settings/payouts', anyOf: ['finance.manage'] },
    { icon: FileText, label: 'Documents', href: '/settings/documents', anyOf: ['documents.manage'] },
  ],
};

export function navGroupsFor(
  sellingReady: boolean,
  /** The member's permission codes; omitted shows every link (tests, unauthenticated shells). */
  permissions?: readonly string[] | null,
): NavGroup[] {
  // Selling: the business first. Not yet: the checklist leads, and the
  // menu is buildable meanwhile — Operations stays hidden, as it always was.
  const groups = sellingReady
    ? [OPERATIONS_GROUP, MENU_GROUP, SELL_GROUP, STORE_GROUP, ACCOUNT_GROUP]
    : [SETUP_GROUP, MENU_GROUP, SELL_GROUP, STORE_GROUP, ACCOUNT_GROUP];
  if (permissions === undefined) return groups;
  // Links the member cannot use are left out, and so are groups left empty.
  // Setup is a checklist the whole team sees; it names no gated capability.
  return groups
    .map((g) => ({
      ...g,
      links: g.links.filter((l) => !l.anyOf || l.anyOf.some((p) => permissions?.includes(p))),
    }))
    .filter((g) => g.links.length > 0);
}

/*
 * Which link is "current": the MOST SPECIFIC one whose href covers the path.
 *
 * A link covers its own sub-pages (/outlets also lights for /outlets/[id]),
 * but where links nest — /meals and /meals/options — only the longer one
 * lights, so "Meals" is not also active on the Options page. One rule instead
 * of a special case per section (the ERP's isItemActive grew one per nested
 * route). The trailing-slash check keeps /meals from matching /meal-plans.
 */
export function activeNavHref(pathname: string, hrefs: readonly string[]): string | null {
  let best: string | null = null;
  for (const href of hrefs) {
    const covers = pathname === href || pathname.startsWith(`${href}/`);
    if (covers && (best === null || href.length > best.length)) best = href;
  }
  return best;
}
