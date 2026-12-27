import type { MealReasonAction } from "@repo/types/enums"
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

interface Page { total: number; page: number; pageSize: number; totalPages: number }

export interface AdminItemRow extends Review {
  id            : string
  merchantId    : string
  name          : string
  description   : string | null
  basePriceMinor: number
  mainImageUrl  : string | null
  status        : MenuItemStatus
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
  priceMinorOverride: number | null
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

/** Why customers are not shown a listing. Empty = nothing on the menu's side. */
export type ListingBlocker =
  | "LISTING_REMOVED" | "DISH_DELETED" | "DISH_DRAFT" | "DISH_ARCHIVED" | "DISH_SUSPENDED" | "DISH_BANNED"
  | "DISH_UNDER_REVIEW" | "DISH_SENT_BACK" | "OPTIONS_UNRESOLVED" | "LISTING_SUSPENDED" | "LISTING_HIDDEN"

export interface AdminOfferingRow {
  id               : string
  menuItemId       : string
  item             : {
    id: string; name: string; status: MenuItemStatus; deletedAt: string | null
    adminStatus: CatalogueAdminStatus; reviewStatus: ProfileReviewStatus; mainImageUrl: string | null
  }
  outlet           : { id: string; name: string; deletedAt: string | null; cityId: string; cityName: string | null }
  merchant         : { id: string; legalBusinessName: string; displayName: string | null }
  country          : Ref
  listPriceMinor   : number
  /** "outlet" = this outlet's own price; "item" = the item's. */
  priceSource      : "outlet" | "item"
  currency         : MenuCurrency
  /** The MERCHANT's sold-out switch. Never set by the ERP. */
  isAvailable      : boolean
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
  /** Customers can be shown it, as far as the menu goes. */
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
  requestedAction: MealReasonAction | null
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
  offerings     : AdminOfferingList["counts"]
  escalations   : { pending: number; latest: CatalogueEscalation[] }
  canActItemWide: boolean
}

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
