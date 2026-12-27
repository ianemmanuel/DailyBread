import type { AddOn, GroupKind, GroupPayload, OptionGroup } from "@/lib/queries/menu"
import { formatPrice, fromMinorUnits, toMinorUnits, type MenuCurrency } from "./money"

/*
 * An option group while the merchant edits it: pure, no I/O.
 *
 * Validation here is a PREVIEW, so the sheet can say something before the save
 * does. The Go backend (catalogue/internal/rules) is the authority: it refuses
 * whatever this misses, and it checks every item that uses the group.
 */

// ─── Kinds ───────────────────────────────────────────────────────────────────

/** What each kind is for, in the merchant's words. */
export const KINDS: Record<GroupKind, { label: string; hint: string }> = {
  VARIANT : { label: "Versions", hint: "The customer picks exactly one, like a size." },
  MODIFIER: { label: "Choices",  hint: "How they want it: a side, a sauce, how it's cooked." },
  ADD_ON  : { label: "Add-ons",  hint: "Optional extras from your add-ons, like extra cheese." },
}

// ─── Drafts ──────────────────────────────────────────────────────────────────

export type DeltaKind = "none" | "extra" | "less"

/** One of the group's own choices, as typed. */
export interface OwnChoice {
  /** React key; stable across edits, never sent. */
  key        : string
  /** Kept, so the choice keeps its id and its sold-out state. */
  id        ?: string
  name       : string
  /** The amount is always positive: the kind carries the sign. */
  kind       : DeltaKind
  amount     : string
  isAvailable: boolean
}

/** An add-on in the group. `amount` blank = the add-on's own price. */
export interface AddOnChoice {
  addOnId   : string
  name      : string
  /** The add-on's own price, shown while the group sets none. */
  priceMinor: number
  amount    : string
  archived  : boolean
}

export interface DraftGroup {
  name       : string
  description: string
  kind       : GroupKind
  minSelect  : number
  maxSelect  : number
  own        : OwnChoice[]
  addOns     : AddOnChoice[]
}

let seq = 0
export const emptyChoice = (): OwnChoice => ({ key: `new-${++seq}`, name: "", kind: "none", amount: "", isAvailable: true })

export const emptyGroup = (kind: GroupKind = "VARIANT"): DraftGroup => ({
  name: "", description: "", kind, minSelect: kind === "VARIANT" ? 1 : 0, maxSelect: 1,
  own: [emptyChoice(), emptyChoice()], addOns: [],
})

export function draftOf(group: OptionGroup, currency: MenuCurrency): DraftGroup {
  return {
    name: group.name, description: group.description ?? "", kind: group.kind, minSelect: group.minSelect, maxSelect: group.maxSelect,
    own: group.choices.filter((c) => !c.addOn).map((c) => ({
      key: c.id, id: c.id, name: c.name, isAvailable: c.isAvailable, ...splitDelta(c.priceMinor, currency),
    })),
    addOns: group.choices.flatMap((c) => c.addOn ? [{
      addOnId: c.addOn.id, name: c.name, priceMinor: c.addOn.priceMinor, archived: c.addOn.archived,
      amount: c.groupPriceMinor === null ? "" : fromMinorUnits(c.groupPriceMinor, currency),
    }] : []),
  }
}

export const addOnChoice = (addOn: AddOn): AddOnChoice => ({
  addOnId: addOn.id, name: addOn.name, priceMinor: addOn.priceMinor, amount: "", archived: addOn.archived,
})

/** The selection rule that is sent: a kind decides part of it. */
export function selectionOf(draft: DraftGroup): { minSelect: number; maxSelect: number } {
  if (draft.kind === "VARIANT") return { minSelect: 1, maxSelect: 1 }
  return { minSelect: draft.kind === "ADD_ON" ? 0 : draft.minSelect, maxSelect: draft.maxSelect }
}

/** What to save, or the first problem in the merchant's words. */
export function groupPayload(draft: DraftGroup, currency: MenuCurrency): { payload: GroupPayload } | { problem: string } {
  const name = draft.name.trim()
  if (!name) return { problem: "Give this group a name." }

  const choices: GroupPayload["choices"] = []
  let available = 0
  if (draft.kind === "ADD_ON") {
    for (const a of draft.addOns) {
      const typed = a.amount.trim()
      const price = typed ? toMinorUnits(typed, currency) : null
      if (typed && price === null) return { problem: `Enter a price for “${a.name}”, or leave it empty to use its own.` }
      choices.push({ addOnId: a.addOnId, groupPriceMinor: price })
    }
    if (choices.length === 0) return { problem: "Pick at least one add-on." }
    available = choices.length
  } else {
    const seen = new Set<string>()
    for (const c of draft.own) {
      const choice = c.name.trim()
      if (!choice) continue
      if (seen.has(choice.toLowerCase())) return { problem: `“${choice}” appears twice.` }
      seen.add(choice.toLowerCase())
      const priceMinor = joinDelta(c.kind, c.amount, currency)
      if (priceMinor === null) {
        return { problem: `Enter how much “${choice}” ${c.kind === "extra" ? "adds" : "takes off"}, or choose No change.` }
      }
      if (c.isAvailable) available++
      choices.push({ ...(c.id ? { id: c.id } : {}), name: choice, priceMinor })
    }
    if (choices.length === 0) return { problem: "Add at least one choice." }
  }

  const { minSelect, maxSelect } = selectionOf(draft)
  if (minSelect > maxSelect) return { problem: "The fewest a customer must pick can't be more than the most they can." }
  if (maxSelect > choices.length) {
    return { problem: `Customers can't pick ${maxSelect} from ${choices.length} choice${choices.length === 1 ? "" : "s"}.` }
  }
  if (available < minSelect) return { problem: "A required group needs enough choices that aren't sold out." }

  return { payload: { name, description: draft.description.trim() || null, kind: draft.kind, minSelect, maxSelect, choices } }
}

// ─── Words ───────────────────────────────────────────────────────────────────

/** The selection rule as a customer-style label: "Required · pick 1". */
export function ruleLabel(minSelect: number, maxSelect: number): string {
  if (minSelect >= 1) {
    if (minSelect === maxSelect) return `Required · pick ${minSelect}`
    return `Required · pick ${minSelect}–${maxSelect}`
  }
  // "Optional · pick 1" read as "must pick one". Optional means a customer
  // may choose nothing, and nothing is pre-selected for them.
  return `Optional · up to ${maxSelect}`
}

/** The same rule as a sentence, under the controls that set it. */
export function ruleSentence(minSelect: number, maxSelect: number): string {
  if (minSelect === 0) return maxSelect === 1 ? "A customer can pick one, or skip it." : `A customer can pick up to ${maxSelect}, or skip it.`
  if (minSelect === maxSelect) return `A customer must pick exactly ${minSelect === 1 ? "one" : minSelect}.`
  return `A customer must pick at least ${minSelect}, up to ${maxSelect}.`
}

/** "+KSh 50.00 extra" · "KSh 50.00 less" · "No extra charge". */
export function describeDelta(priceMinor: number, currency: MenuCurrency): string {
  if (priceMinor === 0) return "No extra charge"
  const amount = formatPrice(Math.abs(priceMinor), currency)
  return priceMinor > 0 ? `+${amount} extra` : `${amount} less`
}

/** The sheet keeps the amount as typed (always positive) and the kind apart,
 *  so a merchant never types a minus sign to mean "cheaper". */
export function splitDelta(priceMinor: number, currency: MenuCurrency): { kind: DeltaKind; amount: string } {
  if (priceMinor === 0) return { kind: "none", amount: "" }
  return { kind: priceMinor > 0 ? "extra" : "less", amount: fromMinorUnits(Math.abs(priceMinor), currency) }
}

/** Back to a signed difference. Null when the amount is not a usable positive
 *  number, so the sheet can say so instead of saving zero. */
export function joinDelta(kind: DeltaKind, amount: string, currency: MenuCurrency): number | null {
  if (kind === "none") return 0
  const minor = toMinorUnits(amount, currency)
  if (minor === null || minor <= 0) return null
  return kind === "extra" ? minor : -minor
}

/** Why customers are not offered this choice now, or null. */
export function choiceState(choice: OptionGroup["choices"][number]): string | null {
  if (choice.addOn?.archived) return "archived"
  if (choice.addOn?.reviewStatus === "MANUALLY_REJECTED") return "changes needed"
  if (choice.addOn?.reviewStatus === "FLAGGED") return "under review"
  if (choice.addOn?.withheld) return "not shown"
  return choice.isAvailable ? null : "sold out"
}
