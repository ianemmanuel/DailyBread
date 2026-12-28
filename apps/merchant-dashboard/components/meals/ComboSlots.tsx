"use client"

import * as React from "react"
import { ChevronDown, ChevronUp, Layers, Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormSection } from "@/components/dashboard/form"
import { newSlot, type SlotDraft } from "@/lib/menu/item-form"
import type { MenuCurrency } from "@/lib/menu/money"
import { useAllMenuItems, type MenuLimits } from "@/lib/queries/menu"
import { MoneyInput } from "./MoneyInput"
import { Segments } from "./Segments"

/*
 * What a combo is made of. Its price is one fixed price; an item in a part may
 * add to it. Each item keeps its own options and what they cost. A combo cannot
 * be part of another, so none is offered here.
 */
export function ComboSlots({ value, onChange, currency, limits, disabled }: {
  value   : SlotDraft[]
  onChange: (value: SlotDraft[]) => void
  currency: MenuCurrency
  limits  : MenuLimits
  disabled: boolean
}) {
  const items = useAllMenuItems()
  const usable = (items.data ?? []).filter((i) => !i.isCombo && i.status !== "ARCHIVED")
  const set = (index: number, change: Partial<SlotDraft>) => onChange(value.map((s, i) => (i === index ? { ...s, ...change } : s)))

  function move(index: number, delta: number) {
    const next = [...value]
    ;[next[index], next[index + delta]] = [next[index + delta]!, next[index]!]
    onChange(next)
  }

  return (
    <FormSection
      icon={Layers}
      title="What's in the combo"
      description="Each part is one pick, like a main or a drink. Every item keeps its own options and their prices."
      aside={<span className="shrink-0 text-xs tabular-nums text-muted-foreground">{value.length}/{limits.slotsPerCombo}</span>}
    >
      {items.isError && <p className="text-xs text-destructive">Couldn&apos;t load your items. Refresh to add one.</p>}
      <ol className="space-y-3" aria-label="Parts of the combo, in the order customers see them">
        {value.map((slot, index) => {
          const label = slot.name.trim() || `Part ${index + 1}`
          const free = usable.filter((i) => !slot.items.some((x) => x.itemId === i.id))
          return (
            <li key={slot.key} className="space-y-3 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <div className="flex flex-col">
                  {([["up", -1, ChevronUp, index === 0], ["down", 1, ChevronDown, index === value.length - 1]] as const).map(([dir, delta, Icon, end]) => (
                    <button key={dir} type="button" disabled={disabled || end} onClick={() => move(index, delta)} aria-label={`Move ${label} ${dir}`}
                      className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30">
                      <Icon className="size-3.5" />
                    </button>
                  ))}
                </div>
                <Input value={slot.name} maxLength={limits.slotName} placeholder={index === 0 ? "Main" : "Drink"} aria-label={`Name of part ${index + 1}`}
                  onChange={(e) => set(index, { name: e.target.value })} disabled={disabled} className="min-w-40 flex-1" />
                <Segments compact label={`${label}: does the customer have to pick`} value={slot.required ? "yes" : "no"} disabled={disabled}
                  onChange={(v) => set(index, { required: v === "yes" })} options={[{ value: "yes", label: "Must pick" }, { value: "no", label: "Optional" }]} />
                <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Remove ${label}`} onClick={() => onChange(value.filter((_, i) => i !== index))}>
                  <X className="size-3.5" />
                </Button>
              </div>

              {slot.items.length > 0 && (
                <ul className="divide-y divide-border">
                  {slot.items.map((item) => (
                    <li key={item.itemId} className="flex flex-wrap items-center justify-between gap-2 py-1.5">
                      <span className="min-w-0 flex-1 basis-40 truncate text-sm text-foreground">
                        {item.name}{item.archived && <span className="ml-1.5 text-[11px] text-warning">(archived: nobody can pick it)</span>}
                      </span>
                      <span className="flex items-center gap-1.5">
                        <MoneyInput size="sm" sign="+" currency={currency} label={`What ${item.name} adds to the price`} value={item.upcharge} disabled={disabled} className="w-32"
                          onChange={(e) => set(index, { items: slot.items.map((x) => (x === item ? { ...x, upcharge: e.target.value } : x)) })} />
                        <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} aria-label={`Take ${item.name} out of ${label}`}
                          onClick={() => set(index, { items: slot.items.filter((x) => x !== item) })}><X className="size-3.5" /></Button>
                      </span>
                    </li>
                  ))}
                </ul>
              )}
              {slot.items.length < limits.itemsPerSlot && free.length > 0 && (
                <Select value="" disabled={disabled}
                  onValueChange={(id) => set(index, { items: [...slot.items, { itemId: id, name: free.find((i) => i.id === id)!.name, archived: false, upcharge: "" }] })}>
                  <SelectTrigger className="w-full" aria-label={`Add an item to ${label}`}><SelectValue placeholder="Add an item…" /></SelectTrigger>
                  <SelectContent>{free.map((i) => <SelectItem key={i.id} value={i.id}>{i.name}{i.status === "DRAFT" ? " (draft)" : ""}</SelectItem>)}</SelectContent>
                </Select>
              )}
            </li>
          )
        })}
      </ol>
      {value.length < limits.slotsPerCombo && (
        <Button type="button" variant="outline" className="w-fit" disabled={disabled} onClick={() => onChange([...value, newSlot()])}><Plus className="size-4" />Add a part</Button>
      )}
      <p className="text-xs text-muted-foreground">A combo is sold out at a location where nothing is left for a part the customer must pick.</p>
    </FormSection>
  )
}
