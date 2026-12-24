import type { OutletProfileChoice } from "@repo/types/merchant-app"

/**
 * What a selection says about the business profile's list: only where the outlet
 * differs from it. Worked out from what is ticked, never from what was stored:
 * an addition the business has since adopted is no difference any more, and the
 * server refuses one that adds nothing.
 */
export function choicesFrom(inherited: string[], selected: string[]): OutletProfileChoice[] {
  return [
    ...selected.filter((id) => !inherited.includes(id)).map((id) => ({ id, mode: "ADD" as const })),
    ...inherited.filter((id) => !selected.includes(id)).map((id) => ({ id, mode: "EXCLUDE" as const })),
  ]
}

/** What can be ticked: what the country offers, and anything already in use that it no longer does. */
export function optionsWith<T extends { id: string; name: string }>(offered: T[], inUse: string[], names: Record<string, string>): (T | { id: string; name: string })[] {
  const missing = [...new Set(inUse)].filter((id) => !offered.some((o) => o.id === id)).map((id) => ({ id, name: names[id] ?? id }))
  return [...offered, ...missing].sort((a, b) => a.name.localeCompare(b.name))
}
