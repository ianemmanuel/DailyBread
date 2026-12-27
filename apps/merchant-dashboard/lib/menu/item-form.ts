import type { ItemPayload, MenuItem, OfferingChange, OfferingState } from "@/lib/queries/menu"
import { fromMinorUnits, toMinorUnits, type MenuCurrency } from "./money"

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
    groupIds       : item.groups.map((g) => g.id),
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

// ─── Where it is sold ────────────────────────────────────────────────────────

/** Per outlet: sold there, and its own price as typed ("" = the item's). */
export type OfferingDraft = Record<string, { offered: boolean; price: string }>

export function offeringDraft(item: MenuItem, currency: MenuCurrency): OfferingDraft {
  return Object.fromEntries(item.offerings.map((o) => [o.outletId, {
    offered: true, price: o.priceMinorOverride === null ? "" : fromMinorUnits(o.priceMinorOverride, currency),
  }]))
}

/** What is typed for one outlet, or null when its price is no amount. */
export function offeringState(draft: OfferingDraft[string] | undefined, currency: MenuCurrency): OfferingState | null {
  if (!draft?.offered) return { offered: false, priceMinorOverride: null }
  if (!draft.price.trim()) return { offered: true, priceMinorOverride: null }
  const price = toMinorUnits(draft.price, currency)
  return price === null || price <= 0 ? null : { offered: true, priceMinorOverride: price }
}

/** Only the outlets that changed, each with what the merchant saw there: two
 *  people changing different outlets never collide. */
export function offeringChanges(
  item: MenuItem, draft: OfferingDraft, outletIds: string[], currency: MenuCurrency,
): { changes: (OfferingChange & { expected: OfferingState })[] } | { invalidOutletId: string } {
  const changes = []
  for (const outletId of outletIds) {
    const is  = item.offerings.find((o) => o.outletId === outletId)
    const was = { offered: !!is, priceMinorOverride: is?.priceMinorOverride ?? null }
    const now = offeringState(draft[outletId], currency)
    if (!now) return { invalidOutletId: outletId }
    if (now.offered === was.offered && now.priceMinorOverride === was.priceMinorOverride) continue
    changes.push({ outletId, ...now, expected: was })
  }
  return { changes }
}

/** What a tag picker offers: the country's, and the item's own even if withdrawn since, so it can be seen and removed. */
export const withOwn = <T extends { id: string; name: string }>(offered: T[], own: { id: string; name: string }[] = []) =>
  [...offered, ...own.filter((o) => !offered.some((x) => x.id === o.id))]
