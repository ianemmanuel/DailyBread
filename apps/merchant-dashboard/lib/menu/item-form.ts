import type { ItemPayload, MenuItem, OfferingChange, OfferingState } from "@/lib/queries/menu"
import { fromMinorUnits, toMinorUnits, type MenuCurrency } from "./money"
import { priceDraft, priceRule, samePrice, SAME_PRICE, type PriceDraft } from "./pricing"

/*
 * What an item's save sends, and how two versions of an item compare: pure.
 */

/** The item's definition as a save would send it: everything the merchant
 *  authored, and nothing else (no review, order, status or outlet). */
export function definitionOf(item: MenuItem): ItemPayload {
  return {
    name           : item.name,
    description    : item.description,
    portionSize    : item.portionSize,
    ingredients    : item.ingredients,
    prepTimeMinutes: item.prepTimeMinutes,
    basePriceMinor : item.basePriceMinor,
    typeId         : item.type?.id ?? null,
    sectionId      : item.section?.id ?? null,
    allergens      : item.allergens && item.allergens.map((a) => ({ allergenId: a.id, presence: a.presence })),
    cuisineIds     : item.cuisines.map((c) => c.id),
    dietaryTagIds  : item.dietaryTags.map((d) => d.id),
    dishTypeIds    : item.dishTypes.map((d) => d.id),
    groupIds       : item.groups.map((g) => g.id),
    slots          : item.slots.map(({ id, name, required, items }) => ({
      id, name, required, items: items.map(({ itemId, upchargeMinor }) => ({ itemId, upchargeMinor })),
    })),
    images         : item.images.map((i) => ({ id: i.id })),
  }
}

/**
 * Two versions with the same definition hold nothing a save could overwrite:
 * the item was reviewed, reordered or put on sale, not edited. The form is
 * keyed on this, and a save refused only because the version moved is retried
 * on it (saveOnLatest).
 */
export const definitionKey = (item: MenuItem) => JSON.stringify(definitionOf(item))

/**
 * Saves an item, and again on the current version when it was refused although
 * nobody edited the item: fixing one of its groups, or reordering the menu,
 * also moves its version. Another person's edit is never overwritten: that
 * refusal is thrown on, for the form to say.
 */
export async function saveOnLatest<T>(
  item  : MenuItem,
  save  : (expectedUpdatedAt: string) => Promise<T>,
  latest: () => Promise<MenuItem>,
): Promise<T> {
  try {
    return await save(item.updatedAt)
  } catch (err) {
    if ((err as { code?: string }).code !== "CATALOGUE_CHANGED") throw err
    const now = await latest()
    if (definitionKey(now) !== definitionKey(item)) throw err
    return save(now.updatedAt)
  }
}

// ─── A combo's parts ─────────────────────────────────────────────────────────

/** One part of a combo, as typed. An empty upcharge is none. */
export interface SlotDraft {
  key     : string
  /** Kept, so the part keeps its id. */
  id     ?: string
  name    : string
  required: boolean
  items   : { itemId: string; name: string; archived: boolean; upcharge: string }[]
}

let seq = 0
export const newSlot = (): SlotDraft => ({ key: `new-${++seq}`, name: "", required: true, items: [] })

export const slotDrafts = (item: MenuItem, currency: MenuCurrency): SlotDraft[] => item.slots.map((s) => ({
  key: s.id, id: s.id, name: s.name, required: s.required,
  items: s.items.map((i) => ({
    itemId: i.itemId, name: i.name, archived: i.status === "ARCHIVED", upcharge: i.upchargeMinor ? fromMinorUnits(i.upchargeMinor, currency) : "",
  })),
}))

/** The parts as a save sends them, or what is wrong with what is typed. */
export function slotsOf(drafts: SlotDraft[], currency: MenuCurrency): { slots: ItemPayload["slots"] } | { problem: string } {
  const slots: ItemPayload["slots"] = []
  for (const d of drafts) {
    const name = d.name.trim()
    if (!name) return { problem: "Name each part of the combo, like Drink or Side." }
    const items = []
    for (const i of d.items) {
      const upchargeMinor = i.upcharge.trim() ? toMinorUnits(i.upcharge, currency) : 0
      if (upchargeMinor === null) return { problem: `Enter what ${i.name} adds to the price, or leave it empty.` }
      items.push({ itemId: i.itemId, upchargeMinor })
    }
    slots.push({ ...(d.id ? { id: d.id } : {}), name, required: d.required, items })
  }
  return { slots }
}

// ─── Where it is sold ────────────────────────────────────────────────────────

/** Per outlet: sold there, and how it is priced there, as typed. */
export type OfferingDraft = Record<string, PriceDraft & { offered: boolean }>

export const offeringDraft = (item: MenuItem, currency: MenuCurrency): OfferingDraft =>
  Object.fromEntries(item.offerings.map((o) => [o.outletId, { offered: true, ...priceDraft(o.price, currency) }]))

/** What is typed for one outlet, or null when its price is no amount. */
export function offeringState(draft: OfferingDraft[string] | undefined, currency: MenuCurrency): OfferingState | null {
  if (!draft?.offered) return { offered: false, price: null }
  const price = priceRule(draft, currency)
  return price && { offered: true, price }
}

/** Only the outlets that changed, each with what the merchant saw there: two
 *  people changing different outlets never collide. */
export function offeringChanges(
  item: MenuItem, draft: OfferingDraft, outletIds: string[], currency: MenuCurrency,
): { changes: (OfferingChange & { expected: OfferingState })[] } | { invalidOutletId: string } {
  const changes = []
  for (const outletId of outletIds) {
    const is  = item.offerings.find((o) => o.outletId === outletId)
    const was: OfferingState = { offered: !!is, price: is?.price ?? null }
    const now = offeringState(draft[outletId], currency)
    if (!now) return { invalidOutletId: outletId }
    if (now.offered === was.offered && (!now.price || samePrice(now.price, was.price!))) continue
    changes.push({ outletId, ...now, expected: was })
  }
  return { changes }
}

export const NOT_OFFERED = { offered: false, ...SAME_PRICE }

/** What a tag picker offers: the country's, and the item's own even if withdrawn since, so it can be seen and removed. */
export const withOwn = <T extends { id: string; name: string }>(offered: T[], own: { id: string; name: string }[] = []) =>
  [...offered, ...own.filter((o) => !offered.some((x) => x.id === o.id))]
