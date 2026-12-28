import type { PriceRule } from "@/lib/queries/menu"
import { formatPrice, fromMinorUnits, toMinorUnits, type MenuCurrency } from "./money"

/*
 * How an outlet prices an item: the rule while it is typed, and in words. The Go
 * backend decides (catalogue/internal/rules/pricing.go); listPrice is a preview
 * held equal to it by the fixture both backends use.
 */

export type PriceMode = PriceRule["mode"]

export const PRICE_MODES: Record<PriceMode, string> = {
  INHERITED : "Same price",
  EXACT     : "Its own price",
  FIXED     : "An amount more or less",
  PERCENTAGE: "A percentage more or less",
}

/** The amount is always positive: `less` carries the sign. */
export interface PriceDraft { mode: PriceMode; value: string; less: boolean }

export const SAME_PRICE: PriceDraft = { mode: "INHERITED", value: "", less: false }

export function priceDraft(rule: PriceRule, currency: MenuCurrency): PriceDraft {
  switch (rule.mode) {
    case "INHERITED" : return SAME_PRICE
    case "EXACT"     : return { mode: rule.mode, value: fromMinorUnits(rule.amountMinor, currency), less: false }
    case "FIXED"     : return { mode: rule.mode, value: fromMinorUnits(Math.abs(rule.amountMinor), currency), less: rule.amountMinor < 0 }
    case "PERCENTAGE": return { mode: rule.mode, value: String(Math.abs(rule.bps) / 100), less: rule.bps < 0 }
  }
}

/** What is typed, or null while it is no price. A percentage has at most two decimals. */
export function priceRule(draft: PriceDraft, currency: MenuCurrency): PriceRule | null {
  if (draft.mode === "INHERITED") return { mode: "INHERITED" }
  const sign = draft.less ? -1 : 1
  if (draft.mode === "PERCENTAGE") {
    const typed = draft.value.trim()
    const bps = /^\d+(\.\d{0,2})?$/.test(typed) ? Math.round(Number(typed) * 100) : 0
    return bps === 0 || sign * bps <= -10_000 ? null : { mode: "PERCENTAGE", bps: sign * bps }
  }
  const amount = toMinorUnits(draft.value, currency)
  if (!amount) return null
  return { mode: draft.mode, amountMinor: draft.mode === "FIXED" ? sign * amount : amount }
}

export const samePrice = (a: PriceRule, b: PriceRule) =>
  a.mode === b.mode
  && ("amountMinor" in a ? a.amountMinor : null) === ("amountMinor" in b ? b.amountMinor : null)
  && ("bps" in a ? a.bps : null) === ("bps" in b ? b.bps : null)

const CEILING = 100_000_000

/** What an item priced at `base` is listed at under the rule, half up to the
 *  smallest unit; null when that is no price, which the backend refuses. */
export function listPrice(base: number, rule: PriceRule): number | null {
  const price = under(base, rule)
  return price >= 1 && price <= CEILING ? price : null
}

function under(base: number, rule: PriceRule): number {
  switch (rule.mode) {
    case "INHERITED" : return base
    case "EXACT"     : return rule.amountMinor
    case "FIXED"     : return base + rule.amountMinor
    case "PERCENTAGE": return Math.floor((base * (10_000 + rule.bps) + 5_000) / 10_000)
  }
}

/** "KSh 100.00 less than the main price" */
export function describePrice(rule: PriceRule, currency: MenuCurrency): string {
  switch (rule.mode) {
    case "INHERITED" : return "the main price"
    case "EXACT"     : return formatPrice(rule.amountMinor, currency)
    case "FIXED"     : return `${formatPrice(Math.abs(rule.amountMinor), currency)} ${rule.amountMinor < 0 ? "less" : "more"} than the main price`
    case "PERCENTAGE": return `${Math.abs(rule.bps) / 100}% ${rule.bps < 0 ? "less" : "more"} than the main price`
  }
}
