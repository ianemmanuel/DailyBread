export type TaxonomyStatus = "ACTIVE" | "SUSPENDED" | "DEPRECATED"

/** The two catalogs share one shape, one service and one set of screens. */
export type FoodTagKind = "cuisines" | "dietary-tags"

export interface FoodTagRow {
  id         : string
  code       : string
  slug       : string
  name       : string
  description: string | null
  status     : TaxonomyStatus
  /** Countries with this entry switched on. */
  countryCount: number
  /** Merchant profiles using it — what makes suspending one a real decision. */
  merchantCount : number
  /** Null when no country is in view. */
  enabledInCountry: boolean | null
  /** The version an edit is made on. */
  updatedAt: string
}

export interface FoodTagListResult {
  tags      : FoodTagRow[]
  /** The country in view: a country admin's own when none was asked for. */
  country   : { id: string; name: string } | null
  /** The viewer writes the platform's list; and what the country in view offers. */
  canManage : boolean
  canOffer  : boolean
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
  /** ACTIVE entries switched on for the country in view — drives the
   *  "offer everything" switch. Null when no country is in view. */
  countryEnabledCount: number | null
  /** ACTIVE entries in the whole catalog, not just this page. */
  activeTotal: number
}

export const FOOD_TAG_META: Record<FoodTagKind, {
  title      : string
  singular   : string
  description: string
  /** What the merchant sees it as, so admin copy matches merchant copy. */
  merchantHint : string
}> = {
  "cuisines": {
    title      : "Cuisines",
    singular   : "cuisine",
    description: "What kind of food a merchant serves. Customers browse and filter by these.",
    merchantHint : "Merchants pick these on their public profile.",
  },
  "dietary-tags": {
    title      : "Dietary tags",
    singular   : "dietary tag",
    description: "Which diets a merchant caters for. A claim they make, so keep the list unambiguous.",
    merchantHint : "Merchants pick these on their public profile.",
  },
}

/** One catalog entry's adoption — the share is
 *  measured against merchant profiles rather than against total selections. */
export interface FoodTagAdoptionItem {
  id     : string
  slug   : string
  name   : string
  status : TaxonomyStatus
  count  : number
  share  : number
  /** Null when no country is in view. */
  offeredInCountry: boolean | null
}

export interface FoodTagAdoptionResult {
  profileTotal  : number
  selectionTotal: number
  unadoptedCount: number
  /** Active entries offered in the country in view; null when none is. */
  offeredCount  : number | null
  items         : FoodTagAdoptionItem[]
}

/** One cuisine, as its page and its form read it. */
export interface CuisineDetail extends Omit<FoodTagRow, "enabledInCountry"> {
  image    : { url: string; width: number; height: number; blurDataUrl: string | null; alt: string | null } | null
  countries: { id: string; name: string }[]
}
