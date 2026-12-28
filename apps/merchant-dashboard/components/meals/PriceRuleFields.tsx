"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import { listPrice, PRICE_MODES, priceRule, type PriceDraft, type PriceMode } from "@/lib/menu/pricing"
import { MoneyInput } from "./MoneyInput"
import { Segments } from "./Segments"

/*
 * How one outlet prices an item: the item's own price, another one, or a
 * difference that follows it when the item's price changes.
 */
export function PriceRuleFields({ value, onChange, currency, place, baseMinor, disabled }: {
  value    : PriceDraft
  onChange : (value: PriceDraft) => void
  currency : MenuCurrency
  /** The outlet, for the fields' names. */
  place    : string
  /** The item's price, for what the difference comes to; null while it is no amount. */
  baseMinor: number | null
  disabled?: boolean
}) {
  const differs = value.mode === "FIXED" || value.mode === "PERCENTAGE"
  const rule = differs ? priceRule(value, currency) : null

  return (
    <div className="flex flex-wrap items-center gap-2">
      <Select value={value.mode} onValueChange={(mode) => onChange({ mode: mode as PriceMode, value: "", less: false })} disabled={disabled}>
        <SelectTrigger className="w-52" aria-label={`How it is priced at ${place}`}><SelectValue /></SelectTrigger>
        <SelectContent>
          {Object.entries(PRICE_MODES).map(([mode, label]) => <SelectItem key={mode} value={mode}>{label}</SelectItem>)}
        </SelectContent>
      </Select>
      {differs && (
        <Segments
          compact
          label={`More or less at ${place}`}
          value={value.less ? "less" : "more"}
          onChange={(v) => onChange({ ...value, less: v === "less" })}
          options={[{ value: "more", label: "More" }, { value: "less", label: "Less" }]}
          disabled={disabled}
        />
      )}
      {(value.mode === "EXACT" || value.mode === "FIXED") && (
        <MoneyInput
          currency={currency}
          label={value.mode === "EXACT" ? `Price at ${place}` : `Difference at ${place}`}
          value={value.value}
          onChange={(e) => onChange({ ...value, value: e.target.value })}
          disabled={disabled}
          className="w-36"
        />
      )}
      {value.mode === "PERCENTAGE" && (
        <span className="flex items-center gap-1.5">
          <Input
            inputMode="decimal"
            aria-label={`Percentage at ${place}`}
            value={value.value}
            onChange={(e) => onChange({ ...value, value: e.target.value })}
            disabled={disabled}
            placeholder="10"
            className="w-20 tabular-nums"
          />
          <span className="text-sm text-muted-foreground">%</span>
        </span>
      )}
      {rule && !!baseMinor && <ComesTo price={listPrice(baseMinor, rule)} currency={currency} />}
    </div>
  )
}

function ComesTo({ price, currency }: { price: number | null; currency: MenuCurrency }) {
  return price === null
    ? <span className="text-xs text-destructive">That comes to no price we can charge.</span>
    : <span className="text-xs tabular-nums text-muted-foreground">= {formatPrice(price, currency)}</span>
}
