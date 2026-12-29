"use client"

import { useMutation, useQuery, useQueryClient, type QueryClient } from "@tanstack/react-query"
import { clientFetch } from "@/lib/api/client"
import type { MenuCurrency } from "@/lib/menu/money"

/*
 * The merchant's catalogue, as the Go backend serves it
 * (/api/merchant/v1/catalogue, docs: backend/docs/menu).
 *
 * An ITEM is authored once and OFFERED at one or more outlets. Option GROUPS
 * and ADD-ONS are shared: an item uses groups, a group of add-ons uses
 * add-ons, and changing one changes every item it reaches. So a save of either
 * asks for its impact first (lib/menu/impact.ts).
 *
 * Menus, scheduled changes and one outlet's own catalogue: lib/queries/menus.ts.
 *
 * Every save sends the version the merchant was looking at. A 409 means it
 * changed meanwhile: what they typed is kept, and they are offered the latest.
 *
 * Prices after offers and tax are its /menu-pricing (MenuPricing below).
 */

export type ReviewStatus = "AUTO_APPROVED" | "FLAGGED" | "MANUALLY_APPROVED" | "MANUALLY_REJECTED"
export type ItemStatus   = "DRAFT" | "ACTIVE" | "ARCHIVED"
export type GroupKind    = "VARIANT" | "MODIFIER" | "ADD_ON"
export type Presence     = "CONTAINS" | "MAY_CONTAIN"

export interface Ref { id: string; name: string }
export interface MenuTagOption extends Ref { description?: string | null }

export interface MenuOutletOption extends Ref {
  address: string
  /** Its lifecycle status. */
  status : string
  /** Its market's clock; null until it has one, and then nothing can be timed there. */
  timezone: string | null
}

/** The backend's limits, so a counter and the refusal never disagree. */
export interface MenuLimits {
  images: number; cuisines: number; dietaryTags: number; dishTypes: number; groupsPerItem: number; choicesPerGroup: number
  name: number; description: number; portionSize: number; ingredients: number; prepTimeMinutes: number
  groupName: number; groupDescription: number; choiceName: number
  addOnName: number; addOnDescription: number; sectionName: number; priceMinor: number
  slotsPerCombo: number; itemsPerSlot: number; slotName: number
  menuName: number; menuDescription: number; menuItems: number; menuWindows: number; menuDates: number
}

export interface MenuContext {
  currency    : MenuCurrency
  /** The outlets this member covers. */
  outlets     : MenuOutletOption[]
  sections    : Ref[]
  types       : Ref[]
  cuisines    : MenuTagOption[]
  dietaryTags : MenuTagOption[]
  /** The platform's list, the same in every country. */
  dishTypes   : MenuTagOption[]
  allergens   : MenuTagOption[]
  /** What this member may do: display only, every route checks again. */
  capabilities: { author: boolean; soldOut: boolean; soldOutEverywhere: boolean }
  limits      : MenuLimits
}

export interface Review {
  reviewStatus   : ReviewStatus
  flagReasons    : string[]
  rejectionReason: string | null
}

export interface MenuItemImage {
  id         : string
  /** The processed public master: stable, never a signed link. */
  url        : string | null
  width      : number
  height     : number
  blurDataUrl: string
}

/** One declared allergen. A null LIST is "not declared"; an empty one is "none". */
export interface DeclaredAllergen extends Ref { presence: Presence }

export interface GroupChoice {
  id             : string
  name           : string
  /** What it adds to the item's price here; may be negative for a group's own choice. */
  priceMinor     : number
  /** For an add-on: this group's own price, or null to follow the add-on's. */
  groupPriceMinor: number | null
  isAvailable    : boolean
  addOn          : {
    id: string; priceMinor: number; archived: boolean; reviewStatus: ReviewStatus
    /** Customers are not shown it, whatever its group says. */
    withheld: boolean
  } | null
}

export interface OptionGroup extends Review {
  id         : string
  name       : string
  description: string | null
  kind       : GroupKind
  minSelect  : number
  maxSelect  : number
  required   : boolean
  choices    : GroupChoice[]
  createdAt  : string
  updatedAt  : string
}

/** A group in the library, with the items that use it. */
export interface LibraryGroup extends OptionGroup {
  usedBy: (Ref & { status: ItemStatus })[]
}

export interface AddOn extends Review {
  id         : string
  name       : string
  description: string | null
  priceMinor : number
  isAvailable: boolean
  archived   : boolean
  allergens  : DeclaredAllergen[] | null
  groups     : Ref[]
  createdAt  : string
  updatedAt  : string
}

/** How an outlet prices an item. Under the last two its price follows the item's. */
export type PriceRule =
  | { mode: "INHERITED" }
  | { mode: "EXACT" | "FIXED"; amountMinor: number }
  | { mode: "PERCENTAGE"; bps: number }

/** A change that is set to happen later: shown wherever the value it changes is edited. */
export interface PendingChange {
  id         : string
  kind       : "MENU_PUBLISH" | "MENU_RETIRE" | "ITEM_PRICE" | "OFFERING_PRICE"
  price      : PriceRule | null
  effectiveAt: string
  timezone   : string
  /** effectiveAt on that clock, "YYYY-MM-DDTHH:mm". */
  localTime  : string
}

/** One part of a combo, and what a customer may pick for it. */
export interface ComboSlot extends Ref {
  required: boolean
  items   : { itemId: string; name: string; status: ItemStatus; upchargeMinor: number }[]
}

/** The item at one outlet. */
export interface MenuOffering {
  id                : string
  outletId          : string
  outletName        : string
  price             : PriceRule
  /** What that comes to. */
  listPriceMinor    : number
  isAvailable       : boolean
  /** When it is back by itself; null while nobody said. */
  soldOutUntil      : string | null
  /** Compulsory choices, or parts of a combo, with too little left here to order the item. */
  missing           : string[]
  /** The section this outlet moved it to; null = the item's own. */
  sectionId         : string | null
  adminStatus       : string
  pendingChange     : PendingChange | null
  /** Why customers are not shown it here; empty when they are. */
  blockers          : string[]
  /** When the outlet's menus serve it. Null while it has no clock, or customers
   *  are not shown it. */
  serving           : Serving | null
}

/** `until` is null for always, `nextAt` while nothing is coming up. */
export interface Serving { now: boolean; until: string | null; nextAt: string | null }

export interface MenuItem extends Review {
  id             : string
  name           : string
  description    : string | null
  portionSize    : string | null
  ingredients    : string | null
  /** Null: the merchant hasn't said, which is not zero. */
  prepTimeMinutes: number | null
  basePriceMinor : number
  /** Where it sits inside its section. Authored, never alphabetical. */
  position       : number
  status         : ItemStatus
  adminStatus    : string
  isCombo        : boolean
  /** A combo's parts; empty for any other item. */
  slots          : ComboSlot[]
  type           : (Ref & { withdrawn: boolean }) | null
  section        : Ref | null
  allergens      : DeclaredAllergen[] | null
  cuisines       : Ref[]
  dietaryTags    : Ref[]
  /** One the platform withdrew since is kept until the merchant takes it off. */
  dishTypes      : (Ref & { withdrawn: boolean })[]
  images         : MenuItemImage[]
  mainImageUrl   : string | null
  groups         : OptionGroup[]
  /** Only the outlets this member covers. */
  offerings      : MenuOffering[]
  /** A change of its own price that is still to come. */
  pendingChange  : PendingChange | null
  createdAt      : string
  updatedAt      : string
}

export interface MenuItemListResult {
  items     : MenuItem[]
  total     : number
  page      : number
  pageSize  : number
  totalPages: number
}

export interface MenuSectionRow extends Ref, Review {
  /** What customers read: its name, or a neutral one while that is held. */
  heading  : string
  position : number
  itemCount: number
  updatedAt: string
}

// ─── Pricing ─────────────────────────────────────────────────────────────────

export interface MenuTaxContext {
  /** Whether a typed price already contains tax. Never assumed. */
  pricesIncludeTax: boolean
  /** "VAT" / "GST" / "Tax": this market's own word. */
  label           : string
  /** Null when the market has set no rate: no tax line, rather than a zero. */
  standardRateBps : number | null
  categories      : {
    id: string; name: string; description: string | null; rateBps: number; rateLabel: string; isStandard: boolean
  }[]
}

/** What a customer at ONE outlet pays right now, from the storefront's own
 *  evaluator. Rendered, never re-derived. */
export interface MenuOutletPricing {
  listPriceMinor: number
  priceMinor    : number
  /** The struck-through figure: only while an offer is applying. */
  wasPriceMinor : number | null
  offer         : { id: string; label: string; percentBps: number | null } | null
}

/** An offer covering an item. No price: what a customer pays differs by outlet. */
export interface MenuItemDiscount {
  id        : string
  /** The merchant's own label. */
  name      : string
  /** What a customer is told it is. */
  label     : string
  percentBps: number
  state     : "SUSPENDED" | "PAUSED" | "EXPIRED" | "EXHAUSTED" | "SCHEDULED" | "AWAITING_GO_LIVE" | "RUNNING"
  /** Whether it changes the price this minute at ANY outlet. Not the same as
   *  RUNNING: a happy-hour offer is RUNNING all week. */
  appliesNow: boolean
}

export interface MenuItemPricing {
  id       : string
  discounts: MenuItemDiscount[]
  outlets  : { offeringId: string; outletId: string; pricing: MenuOutletPricing }[]
}

export interface MenuPricing { tax: MenuTaxContext; items: MenuItemPricing[] }

// ─── What a save sends ───────────────────────────────────────────────────────

export type AllergenPayload = { allergenId: string; presence: Presence }[] | null

/** Every field, always: the backend refuses a save that leaves one out, so a
 *  forgotten field can never erase what was stored. */
export interface ItemPayload {
  name           : string
  description    : string | null
  portionSize    : string | null
  ingredients    : string | null
  prepTimeMinutes: number | null
  basePriceMinor : number
  typeId         : string | null
  sectionId      : string | null
  allergens      : AllergenPayload
  cuisineIds     : string[]
  dietaryTagIds  : string[]
  dishTypeIds    : string[]
  groupIds       : string[]
  slots          : { id?: string; name: string; required: boolean; items: { itemId: string; upchargeMinor: number }[] }[]
  images         : ({ id: string } | { uploadId: string })[]
}

export interface OfferingState { offered: boolean; price: PriceRule | null }
export type OfferingChange = OfferingState & { outletId: string }

export interface GroupPayload {
  name       : string
  description: string | null
  kind       : GroupKind
  minSelect  : number
  maxSelect  : number
  choices    : ({ id?: string; name: string; priceMinor: number } | { addOnId: string; groupPriceMinor: number | null })[]
}

export interface AddOnPayload {
  name       : string
  description: string | null
  priceMinor : number
  allergens  : AllergenPayload
}

/** What a change to something shared does to the items using it. */
export interface Impact {
  impactKey           : string
  confirmationRequired: boolean
  items: {
    id: string; name: string; status: ItemStatus
    outlets: { outletId: string; priceMinor: number }[]
    lowestBeforeMinor: number
    lowestAfterMinor : number
    problem: { code: string; message: string } | null
  }[]
  prices : { group: string; choice: string; beforeMinor: number | null; afterMinor: number | null }[]
  /** An item on the menu would become invalid: it cannot be saved. */
  blocked: boolean
}

export interface Versioned { expectedUpdatedAt: string }
/** The scheduled changes the merchant was shown: a save by hand is refused while there is another. */
export interface Acknowledged { acknowledgedChanges: string[] }
interface Confirmed extends Versioned { impactKey: string }

// ─── Reads ───────────────────────────────────────────────────────────────────

const API = "/api/catalogue"

export const menuKeys = {
  all     : ["menu"] as const,
  context : ["menu", "context"] as const,
  items   : ["menu", "items"] as const,
  sections: ["menu", "sections"] as const,
  groups  : ["menu", "groups"] as const,
  addOns  : ["menu", "add-ons"] as const,
}

/** Currency, outlets, lists, limits and what this member may do. */
export function useMenuContext() {
  return useQuery({
    queryKey : menuKeys.context,
    queryFn  : () => clientFetch<MenuContext>(`${API}/context`),
    staleTime: 5 * 60 * 1000,
  })
}

/** Every item, in pages of at most 200 (the backend's limit). The arrange view
 *  needs the whole menu: it cannot decide what comes third on page two. */
export function useAllMenuItems() {
  return useQuery({
    queryKey: [...menuKeys.items, "all"],
    queryFn : async () => {
      const items: MenuItem[] = []
      for (let page = 1; ; page++) {
        const got = await clientFetch<MenuItemListResult>(`${API}/items?page=${page}&pageSize=200`)
        items.push(...got.items)
        if (page >= got.totalPages) return items
      }
    },
  })
}

export function fetchMenuItem(itemId: string) {
  return clientFetch<MenuItem>(`${API}/items/${itemId}`)
}

export function useOptionGroups() {
  return useQuery({
    queryKey: menuKeys.groups,
    queryFn : async () => (await clientFetch<{ groups: LibraryGroup[] }>(`${API}/modifier-groups`)).groups,
  })
}

export function useAddOns(archived = false) {
  return useQuery({
    queryKey: [...menuKeys.addOns, archived],
    queryFn : async () => (await clientFetch<{ addOns: AddOn[] }>(`${API}/add-ons${archived ? "?archived=true" : ""}`)).addOns,
  })
}

export function useMenuSections() {
  return useQuery({
    queryKey: menuKeys.sections,
    queryFn : async () => (await clientFetch<{ sections: MenuSectionRow[] }>(`${API}/sections`)).sections,
  })
}

// ─── Writes ──────────────────────────────────────────────────────────────────

export const send = <T,>(method: string, path: string, body?: unknown) =>
  clientFetch<T>(`${API}${path}`, { method, ...(body === undefined ? {} : { body: JSON.stringify(body) }) })

/*
 * A catalogue write moves more than what it names: a group's save can change
 * an item's review, an add-on's price every group it is in. So each one marks
 * the whole menu stale, and only what is on screen is read again.
 */
export function useMenuWrite<Args, Out>(write: (args: Args) => Promise<Out>, also?: (client: QueryClient, args: Args) => void) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: write,
    onSuccess : (_out, args) => {
      void client.invalidateQueries({ queryKey: menuKeys.all })
      also?.(client, args)
    },
  })
}

export const useCreateMenuItem = () =>
  useMenuWrite((body: ItemPayload & { isCombo: boolean; offerings: OfferingChange[] }) => send<MenuItem>("POST", "/items", body))

export const useUpdateMenuItem = (itemId: string) =>
  useMenuWrite((body: ItemPayload & Versioned & Acknowledged) => send<MenuItem>("PUT", `/items/${itemId}`, body))

/** Put it on the menu, archive it, or bring it back. Nothing is lost either way. */
export const useSetMenuItemStatus = () =>
  useMenuWrite(({ itemId, ...body }: { itemId: string; status: "ACTIVE" | "ARCHIVED" } & Versioned) =>
    send<MenuItem>("POST", `/items/${itemId}/status`, body))

/** Soft delete: it leaves the menu; the backend keeps the row. */
export const useDeleteMenuItem = (itemId: string) =>
  useMenuWrite<void, { id: string }>(() => send("DELETE", `/items/${itemId}`))

/** Where it is sold and at what price. `expected` is what the merchant saw. */
export const useSaveOfferings = (itemId: string) =>
  useMenuWrite((body: { offerings: (OfferingChange & { expected: OfferingState })[] } & Acknowledged) =>
    send<MenuItem>("PUT", `/items/${itemId}/offerings`, body))

/** An item, a group's own choice or an add-on: sold out at ONE outlet, or back.
 *  `until` is a time on the outlet's clock; without it, until somebody says so. */
export const useSetAvailabilityAt = () =>
  useMenuWrite(({ outletId, what, id, ...body }: {
    outletId: string; what: "offerings" | "modifier-options" | "add-ons"; id: string; isAvailable: boolean; until?: string
  }) => send<{ isAvailable: boolean }>("PATCH", `/outlets/${outletId}/${what}/${id}/availability`, body))

/** One of a group's own choices, at every outlet. */
export const useSetChoiceAvailability = () =>
  useMenuWrite(({ choiceId, isAvailable }: { choiceId: string; isAvailable: boolean }) =>
    send<{ isAvailable: boolean }>("PATCH", `/modifier-options/${choiceId}/availability`, { isAvailable }))

/** An add-on, in every group and at every outlet. */
export const useSetAddOnAvailability = () =>
  useMenuWrite(({ addOnId, isAvailable }: { addOnId: string; isAvailable: boolean }) =>
    send<{ isAvailable: boolean }>("PATCH", `/add-ons/${addOnId}/availability`, { isAvailable }))

export const useCreateGroup = () => useMenuWrite((body: GroupPayload) => send<LibraryGroup>("POST", "/modifier-groups", body))

export const groupImpact = (groupId: string, body: GroupPayload & Versioned) =>
  send<Impact>("POST", `/modifier-groups/${groupId}/impact`, body)

export const useUpdateGroup = () =>
  useMenuWrite(({ groupId, ...body }: { groupId: string } & GroupPayload & Confirmed) =>
    send<LibraryGroup>("PUT", `/modifier-groups/${groupId}`, body))

/** Refused while an item uses it. */
export const useDeleteGroup = () => useMenuWrite((groupId: string) => send<{ id: string }>("DELETE", `/modifier-groups/${groupId}`))

export const useCreateAddOn = () => useMenuWrite((body: AddOnPayload) => send<AddOn>("POST", "/add-ons", body))

export const addOnImpact = (addOnId: string, body: ({ change: "SAVE" } & AddOnPayload & Versioned) | ({ change: "ARCHIVE" | "RESTORE" } & Versioned)) =>
  send<Impact>("POST", `/add-ons/${addOnId}/impact`, body)

export const useUpdateAddOn = () =>
  useMenuWrite(({ addOnId, ...body }: { addOnId: string } & AddOnPayload & Confirmed) => send<AddOn>("PUT", `/add-ons/${addOnId}`, body))

export const useArchiveAddOn = () =>
  useMenuWrite(({ addOnId, archive, ...body }: { addOnId: string; archive: boolean } & Confirmed) =>
    send<AddOn>("POST", `/add-ons/${addOnId}/${archive ? "archive" : "restore"}`, body))

export const useCreateMenuSection = () => useMenuWrite((name: string) => send<Ref>("POST", "/sections", { name }))

export const useRenameMenuSection = () =>
  useMenuWrite(({ sectionId, ...body }: { sectionId: string; name: string } & Versioned) => send<Ref>("PATCH", `/sections/${sectionId}`, body))

/** The heading goes; its items stay, without a section. */
export const useDeleteMenuSection = () =>
  useMenuWrite((sectionId: string) => send<{ freedItems: number }>("DELETE", `/sections/${sectionId}`))

/* Every reorder sends the WHOLE list: there is no right place for a row that
 * was left out, so the backend refuses a partial one. */
export const useReorderMenuSections = () => useMenuWrite((sectionIds: string[]) => send("PUT", "/sections/order", { sectionIds }))

/** `sectionId: null` arranges the items without a section. */
export const useReorderMenuItems = () =>
  useMenuWrite((body: { sectionId: string | null; itemIds: string[] }) => send("PUT", "/items/order", body))

/**
 * The merchant's own currency, with its number of minor-unit digits: a money
 * field is typed in major units and stored in minor ones, and the scale is 0
 * for UGX and 3 for KWD. The catalogue context is where it is already cached.
 */
export function useMerchantCurrency() {
  const { data, isLoading } = useMenuContext()
  return { currency: data?.currency ?? null, isLoading }
}
