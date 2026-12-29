import type { ReasonAction } from "@repo/types/enums"
import type { ProfileReviewStatus } from "./merchant.types"

/*
 * The catalogue as the Go backend serves it to the ERP (/admin/v1/catalogue).
 * Every field is the server's answer; nothing here is re-derived in the browser.
 *
 *   item      a merchant's reusable definition of something it sells
 *   group     a set of choices, used by any number of items
 *   add-on    a priced extra, used by any number of ADD_ON groups
 *   offering  one item sold at one outlet (screens say "listing")
 */

interface Ref { id: string; name: string }

/** The platform's sanction, independent of the content verdict. */
export type CatalogueAdminStatus = "ACTIVE" | "SUSPENDED" | "BANNED"
/** The merchant's own: only an ACTIVE item is on the menu. */
export type MenuItemStatus = "DRAFT" | "ACTIVE" | "ARCHIVED"

/** This ERP spans countries, so every row carries its own. minorUnitDigits is never assumed to be 2. */
export interface MenuCurrency { code: string; symbol: string; minorUnitDigits: number }

export interface Review {
  reviewStatus   : ProfileReviewStatus
  flagReasons    : string[]
  rejectionReason: string | null
}

export interface CatalogueMerchant { id: string; legalBusinessName: string; countryId: string }

export interface QueueCounts { flagged: number; rejected: number }
export interface ItemCounts extends QueueCounts { suspended: number; banned: number }

/** How an outlet prices an item: the item's own price, its own, or so much more or less. */
export type PriceRule =
  | { mode: "INHERITED" }
  | { mode: "EXACT" | "FIXED"; amountMinor: number }
  | { mode: "PERCENTAGE"; bps: number }

/** A change waiting for its time. localTime is "YYYY-MM-DDTHH:mm" on the clock of `timezone`. */
export interface PendingChange {
  id         : string
  kind       : "MENU_PUBLISH" | "MENU_RETIRE" | "ITEM_PRICE" | "OFFERING_PRICE"
  price      : PriceRule | null
  effectiveAt: string
  timezone   : string
  localTime  : string
}

/** A part of a combo, and what may be picked for it. */
export interface ComboSlot {
  id      : string
  name    : string
  required: boolean
  items   : { itemId: string; name: string; status: MenuItemStatus; upchargeMinor: number }[]
}

interface Page { total: number; page: number; pageSize: number; totalPages: number }

export interface AdminItemRow extends Review {
  id            : string
  merchantId    : string
  name          : string
  description   : string | null
  basePriceMinor: number
  mainImageUrl  : string | null
  status        : MenuItemStatus
  isCombo       : boolean
  adminStatus   : CatalogueAdminStatus
  flaggedAt     : string | null
  outletCount   : number
  currency      : MenuCurrency
  section       : Ref | null
  merchant      : CatalogueMerchant
  createdAt     : string
  updatedAt     : string
}

export interface AdminItemList extends Page { items: AdminItemRow[]; counts: ItemCounts }

/** One choice of a group. addOn is set on the choices of an ADD_ON group. */
export interface AdminChoice {
  id             : string
  name           : string
  /** What it adds to the item (or takes off), at this group's price. */
  priceMinor     : number
  /** The group's own price, when it has one: the add-on's price otherwise applies. */
  groupPriceMinor: number | null
  isAvailable    : boolean
  /** withheld: customers are not shown this choice. The item stays on sale. */
  addOn          : { id: string; priceMinor: number; archived: boolean; reviewStatus: ProfileReviewStatus; withheld: boolean } | null
}

export type GroupKind = "VARIANT" | "MODIFIER" | "ADD_ON"

export interface AdminGroup extends Review {
  id         : string
  name       : string
  description: string | null
  kind       : GroupKind
  minSelect  : number
  maxSelect  : number
  required   : boolean
  choices    : AdminChoice[]
  createdAt  : string
  /** The version a verdict is given on. */
  updatedAt  : string
}

/** A group on an item: its verdict is its own, because other items may use it. */
export interface AdminItemGroup extends AdminGroup {
  /** While true, every item using this group stays off the marketplace. */
  blocksItem : boolean
  usedByCount: number
}

export interface AdminGroupRow extends AdminGroup {
  blocksItem    : boolean
  usedBy        : { id: string; name: string; status: MenuItemStatus }[]
  flaggedAt     : string | null
  merchant      : CatalogueMerchant
  currency      : MenuCurrency
  canActItemWide: boolean
}
export interface AdminGroupList extends Page { groups: AdminGroupRow[]; counts: QueueCounts }

export interface DeclaredAllergen { id: string; name: string; presence: "CONTAINS" | "MAY_CONTAIN" }

export interface AdminAddOnRow extends Review {
  id            : string
  name          : string
  description   : string | null
  priceMinor    : number
  isAvailable   : boolean
  archived      : boolean
  /** null: the merchant has not declared any. []: they declared none. */
  allergens     : DeclaredAllergen[] | null
  groups        : Ref[]
  withheld      : boolean
  flaggedAt     : string | null
  merchant      : CatalogueMerchant
  currency      : MenuCurrency
  canActItemWide: boolean
  createdAt     : string
  updatedAt     : string
}
export interface AdminAddOnList extends Page { addOns: AdminAddOnRow[]; counts: QueueCounts }

export interface CatalogueImage { id: string; url: string | null; width: number; height: number }

/** The whole definition, as every surface reads it. */
export interface ItemDefinition extends Review {
  id             : string
  name           : string
  description    : string | null
  portionSize    : string | null
  ingredients    : string | null
  /** Minutes from accepted to ready. null: the merchant hasn't said, which is not zero. */
  prepTimeMinutes: number | null
  basePriceMinor : number
  status         : MenuItemStatus
  adminStatus    : CatalogueAdminStatus
  isCombo        : boolean
  /** Of a combo; empty otherwise. */
  slots          : ComboSlot[]
  /** The item's own price, about to change. */
  pendingChange  : PendingChange | null
  type           : (Ref & { withdrawn: boolean }) | null
  section        : Ref | null
  /** null: not declared. []: declared none. */
  allergens      : DeclaredAllergen[] | null
  cuisines       : Ref[]
  dietaryTags    : Ref[]
  images         : CatalogueImage[]
  mainImageUrl   : string | null
  groups         : AdminGroup[]
  createdAt      : string
  updatedAt      : string
}

export interface AdminItemOutlet {
  offeringId        : string
  outletId          : string
  outletName        : string
  outletAddress     : string
  outletCity        : string | null
  /** The OUTLET's own three axes: an item hidden because of where it is sold is
   *  a different problem from one hidden for itself. */
  outletStatus      : string
  outletReviewStatus: ProfileReviewStatus
  outletClearance   : string
  isAvailable       : boolean
  /** When it is back by itself. null: once the merchant says. */
  soldOutUntil      : string | null
  price             : PriceRule
  listPriceMinor    : number
  /** The platform's controls at this outlet only. */
  adminStatus       : CatalogueAdminStatus
  adminHiddenAt     : string | null
}

export interface AdminItemDetail extends Omit<ItemDefinition, "groups"> {
  groups                 : AdminItemGroup[]
  merchant               : CatalogueMerchant
  currency               : MenuCurrency
  flaggedAt              : string | null
  adminSuspendedAt       : string | null
  adminBannedAt          : string | null
  outlets                : AdminItemOutlet[]
  /** Across ALL outlets: how far an item-wide decision reaches. */
  outletCount            : number
  outsideScopeOutletCount: number
  /** May this admin act on the item at every outlet? A market admin acts on one listing instead. */
  canActItemWide         : boolean
}

// ─── Listings: one item at one outlet ────────────────────────────────────────

/** Why customers are not shown a listing. Empty = nothing on the catalogue's side. */
export type ListingBlocker =
  | "LISTING_REMOVED" | "DISH_DELETED" | "DISH_DRAFT" | "DISH_ARCHIVED" | "DISH_SUSPENDED" | "DISH_BANNED"
  | "DISH_UNDER_REVIEW" | "DISH_SENT_BACK" | "OPTIONS_UNRESOLVED" | "COMBO_INCOMPLETE" | "LISTING_SUSPENDED" | "LISTING_HIDDEN"
  | "SECTION_HIDDEN" | "NOT_ON_MENU"

export interface AdminOfferingRow {
  id               : string
  menuItemId       : string
  item             : {
    id: string; name: string; status: MenuItemStatus; isCombo: boolean; deletedAt: string | null
    adminStatus: CatalogueAdminStatus; reviewStatus: ProfileReviewStatus; mainImageUrl: string | null
  }
  outlet           : { id: string; name: string; deletedAt: string | null; cityId: string; cityName: string | null }
  merchant         : { id: string; legalBusinessName: string; displayName: string | null }
  country          : Ref
  listPriceMinor   : number
  /** How this outlet prices it. */
  price            : PriceRule
  currency         : MenuCurrency
  /** The MERCHANT's sold-out switch. Never set by the ERP. */
  isAvailable      : boolean
  soldOutUntil     : string | null
  adminStatus      : CatalogueAdminStatus
  adminSuspendedAt : string | null
  /** Non-null means hidden. Independent of the suspension above. */
  adminHiddenAt    : string | null
  removedAt        : string | null
  blockers         : ListingBlocker[]
  merchantUpdatedAt: string | null
  createdAt        : string
  updatedAt        : string
}

export interface AdminOfferingList extends Page {
  offerings: AdminOfferingRow[]
  counts   : { current: number; unavailable: number; hidden: number; suspended: number }
}

interface Past { id: string; action: string; by: string | null; createdAt: string }

export interface AdminOfferingDetail extends Omit<AdminOfferingRow, "outlet"> {
  outlet: AdminOfferingRow["outlet"] & {
    addressLine1: string; neighborhood: string | null; status: string; reviewStatus: string; clearanceStatus: string
    /** Customers can be offered this outlet at all, and order from it now. */
    isTrading: boolean; isOpenNow: boolean
  }
  /** null once the merchant deleted the item. */
  definition     : ItemDefinition | null
  /** Customers can be shown it, as far as the catalogue goes. */
  listable       : boolean
  itemOutletCount: number
  /** The platform's decisions here, newest first. `reason` is the snapshot
   *  recorded at the time; `legacyText` is an old free-text one, as it was. */
  decisions      : (Past & {
    reason: {
      code: string | null; label: string | null; merchantMessage: string | null
      isOther: boolean; internalNote: string | null; legacyText: string | null
    }
  })[]
  /** The merchant's own changes here. */
  activity       : (Past & { changes: unknown })[]
  escalation     : { canEscalate: boolean; latest: CatalogueEscalation | null }
}

export interface CatalogueEscalation {
  id             : string
  status         : "PENDING" | "RESOLVED"
  note           : string
  requestedAction: ReasonAction | null
  resolutionNote : string | null
  createdAt      : string
  resolvedAt     : string | null
  offeringId     : string
  menuItemId     : string
  itemName       : string
  outletId       : string
  outletName     : string
  countryName    : string
  createdBy      : Ref
  assignedTo     : Ref
  resolvedBy     : Ref | null
  /** The scope half of the rule; the route also needs meals:moderate. */
  canResolve     : boolean
}

export interface CatalogueOverview {
  items         : ItemCounts
  modifierGroups: QueueCounts
  addOns        : QueueCounts
  /** The names of menus and sections. */
  labels        : QueueCounts
  offerings     : AdminOfferingList["counts"]
  escalations   : { pending: number; latest: CatalogueEscalation[] }
  canActItemWide: boolean
}

// ─── Menus and scheduled changes: the merchant's, read only here ─────────────

export interface MenuHours { openTime: string; closeTime: string }
export interface MenuSchedule {
  alwaysOn: boolean
  windows : (MenuHours & { dayOfWeek: string })[]
  /** Days that differ. No hours: not served that day. */
  dates   : { date: string; hours: MenuHours[] }[]
}

export type MenuStatus = "DRAFT" | "PUBLISHED" | "RETIRED"

export interface AdminMenu extends Review {
  id           : string
  name         : string
  /** What customers read: its name, or a neutral one while its words are held. */
  heading      : string
  description  : string | null
  status       : MenuStatus
  image        : CatalogueImage | null
  schedule     : MenuSchedule
  items        : { id: string; name: string; status: MenuItemStatus; isCombo: boolean }[]
  outlets      : {
    id: string; name: string; address: string; status: string
    /** null: its country has no clock yet, so nothing timed can be served there. */
    timezone: string | null
    /** Its own times, when they differ from the menu's. */
    schedule: MenuSchedule | null
    /** Published menus only: whether its hours say it is served now. */
    serving : { now: boolean; until: string | null; nextAt: string | null } | null
  }[]
  pendingChange: PendingChange | null
  merchant     : CatalogueMerchant
  outsideScopeOutletCount: number
  createdAt    : string
  updatedAt    : string
}
export interface AdminMenuList extends Page { menus: AdminMenu[] }

/** The words of a published menu or of a section. Held, they are replaced by a neutral heading; nothing under them goes off sale. */
export interface AdminLabelRow extends Review {
  kind          : "MENU" | "SECTION"
  id            : string
  name          : string
  description   : string | null
  /** What customers read in its place now: its name once cleared. */
  shownAs       : string
  flaggedAt     : string | null
  reviewedAt    : string | null
  itemCount     : number
  outletCount   : number
  merchant      : CatalogueMerchant
  canActItemWide: boolean
  /** The version a verdict is given on. */
  updatedAt     : string
}
export interface AdminLabelList extends Page { labels: AdminLabelRow[]; counts: QueueCounts }

/** NO_EFFECT: when its time came, what it was to set was already so. */
export type ScheduledChangeStatus = "PENDING" | "APPLIED" | "NO_EFFECT" | "CANCELLED" | "FAILED"

export interface AdminScheduledChange extends PendingChange {
  status   : ScheduledChangeStatus
  menu     : Ref | null
  item     : Ref | null
  outlet   : Ref | null
  endedAt  : string | null
  /** Why it did not happen, as the merchant was told. */
  failure  : { code: string; message: string } | null
  createdAt: string
  merchant : CatalogueMerchant
  currency : MenuCurrency
}
export interface AdminScheduledChangeList extends Page { scheduledChanges: AdminScheduledChange[] }

// ─── The platform's lists ────────────────────────────────────────────────────

export interface PlatformEntry {
  id          : string
  /** The stable identifier: it never changes, so renaming is safe. */
  code        : string
  name        : string
  description?: string | null
  position    : number
  status      : "ACTIVE" | "DEPRECATED"
  /** Items with this type, or countries that list this allergen. */
  usedBy      : number
  updatedAt   : string
}

export interface CountryAllergens {
  country         : Ref
  allergens       : { id: string; code: string; name: string; description: string | null }[]
  /** No list of its own yet: merchants there declare from the whole platform list. */
  usesPlatformList: boolean
  approval        : { source: string; approvedBy: Ref; approvedAt: string } | null
  canManage       : boolean
  canApprove      : boolean
}

/** Minor units to a display string, using the row's own currency. */
export function formatMenuPrice(minor: number, currency: MenuCurrency): string {
  const value = minor / 10 ** currency.minorUnitDigits
  try {
    return new Intl.NumberFormat(undefined, {
      style                : "currency",
      currency             : currency.code,
      minimumFractionDigits: currency.minorUnitDigits,
      maximumFractionDigits: currency.minorUnitDigits,
    }).format(value)
  } catch {
    // An unknown or malformed ISO code must not blank out a price.
    return `${currency.symbol} ${value.toFixed(currency.minorUnitDigits)}`
  }
}
