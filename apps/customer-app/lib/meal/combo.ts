import type { QuoteLineRequest, StorefrontModifierGroup, StorefrontPart } from "@repo/types/customer-app"
import { groupState, previewPrice, type MealSelection } from "./selection"

/*
 * Everything chosen on one meal: its own groups, and for a combo what was picked
 * for each part with that item's groups. Pure; checked by
 * `scripts/check-meal-selection.ts`. The same indicative rules as selection.ts:
 * the Go backend's quote decides what may be ordered and what it costs.
 */
export interface PartPick {
  itemId : string
  choices: MealSelection
}

export interface MealChoice {
  choices: MealSelection
  /** slotId → what was picked. */
  picks  : Readonly<Record<string, PartPick>>
}

export const NOTHING_CHOSEN: MealChoice = { choices: {}, picks: {} }

export interface ChoicePreview {
  /** What the choices add to the meal's price. */
  addedMinor: number
  totalMinor: number | null
  /** Names of what still has to be chosen. */
  missing   : string[]
  hasChoices: boolean
}

export function previewChoice(
  listPriceMinor: number,
  groups: readonly StorefrontModifierGroup[],
  parts : readonly StorefrontPart[],
  choice: MealChoice,
): ChoicePreview {
  const own = previewPrice(listPriceMinor, groups, choice.choices)
  let addedMinor = own.optionsMinor
  let hasChoices = own.hasChoices
  const missing: string[] = []

  for (const part of parts) {
    const pick = choice.picks[part.id]
    const item = part.items.find((i) => i.id === pick?.itemId && i.isAvailable)
    if (!pick || !item) {
      if (part.isRequired) missing.push(part.name)
      continue
    }
    hasChoices = true
    const inner = previewPrice(0, item.modifierGroups, pick.choices)
    addedMinor += item.upchargeMinor + inner.optionsMinor
    missing.push(...item.modifierGroups.filter((g) => inner.incomplete.includes(g.id)).map((g) => `${g.name} (${item.name})`))
  }
  missing.push(...groups.filter((g) => own.incomplete.includes(g.id)).map((g) => g.name))

  const total = listPriceMinor + addedMinor
  return { addedMinor, totalMinor: total >= 0 ? total : null, missing, hasChoices }
}

/** Whether a pick of this item can be completed: one whose required choices have
 *  run out cannot. */
export function canPick(item: StorefrontPart["items"][number]): boolean {
  return item.isAvailable && item.modifierGroups.every((g) => groupState(g, []).kind !== "blocked")
}

/** The line to ask a quote for. Never a price. */
export function quoteLine(offeringId: string, choice: MealChoice): QuoteLineRequest {
  const ids = (selection: MealSelection) => Object.values(selection).flat()
  return {
    offeringId,
    quantity : 1,
    choiceIds: ids(choice.choices),
    parts    : Object.entries(choice.picks).map(([slotId, pick]) => ({
      slotId, itemId: pick.itemId, choiceIds: ids(pick.choices),
    })),
  }
}
