"use client"

import * as React from "react"
import { ChevronDown, ChevronUp, Pencil, Plus, SlidersHorizontal, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormSection } from "@/components/dashboard/form"
import type { MenuCurrency } from "@/lib/menu/money"
import { KINDS } from "@/lib/menu/option-groups"
import type { LibraryGroup, OptionGroup } from "@/lib/queries/menu"
import { OptionGroupCard } from "./OptionGroupCard"

/*
 * Which of the merchant's option groups this item uses, in the order a
 * customer meets them. Picking and ordering are saved with the item; a group's
 * own content saves by itself, because other items may use it.
 */
export function MealGroupPicker({ currency, value, onChange, library, failed, known, max, onCreate, onEdit, disabled }: {
  currency: MenuCurrency
  value   : string[]
  onChange: (groupIds: string[]) => void
  /** Undefined while it loads. */
  library : LibraryGroup[] | undefined
  failed  : boolean
  /** The saved item's groups, shown until the library is there. */
  known   : OptionGroup[]
  max     : number
  onCreate: () => void
  onEdit  : (group: LibraryGroup) => void
  disabled: boolean
}) {
  const free = (library ?? []).filter((g) => !value.includes(g.id))

  function move(index: number, delta: number) {
    const next = [...value]
    ;[next[index], next[index + delta]] = [next[index + delta]!, next[index]!]
    onChange(next)
  }

  return (
    // The anchor a review notice links to.
    <div id="options" className="scroll-mt-24">
      <FormSection
        icon={SlidersHorizontal}
        title="Options"
        description="Sizes, sides and extras a customer picks on this item. A group can be used on several items, and changing it changes all of them."
        aside={<span className="shrink-0 text-xs tabular-nums text-muted-foreground">{value.length}/{max}</span>}
      >
        {value.length === 0 && (
          <p className="rounded-xl border border-dashed border-border px-4 py-5 text-center text-sm text-muted-foreground">
            No options on this item. Plenty need none.
          </p>
        )}
        <ol className="space-y-3" aria-label="Option groups, in the order customers see them">
          {value.map((id, index) => {
            const own = library?.find((g) => g.id === id)
            const group = own ?? known.find((g) => g.id === id)
            if (!group) return null
            const others = own ? own.usedBy.length - (known.some((g) => g.id === id) ? 1 : 0) : 0
            return (
              <li key={id}>
                <OptionGroupCard
                  group={group}
                  currency={currency}
                  before={
                    <div className="flex flex-col pt-0.5">
                      <Arrow dir="up" name={group.name} disabled={disabled || index === 0} onClick={() => move(index, -1)} />
                      <Arrow dir="down" name={group.name} disabled={disabled || index === value.length - 1} onClick={() => move(index, 1)} />
                    </div>
                  }
                  actions={
                    <>
                      {own && (
                        <Button type="button" variant="ghost" size="sm" onClick={() => onEdit(own)} disabled={disabled}>
                          <Pencil className="size-3.5" />Edit<span className="sr-only"> {group.name}</span>
                        </Button>
                      )}
                      <Button type="button" variant="ghost" size="icon-sm" disabled={disabled} onClick={() => onChange(value.filter((g) => g !== id))} aria-label={`Take ${group.name} off this item`}>
                        <X className="size-3.5" />
                      </Button>
                    </>
                  }
                  footer={others > 0 && <p className="text-xs text-muted-foreground">Also used by {others} other item{others === 1 ? "" : "s"}.</p>}
                />
              </li>
            )
          })}
        </ol>

        {failed && <p className="text-xs text-destructive">Couldn&apos;t load your other groups. Refresh to add one.</p>}
        {value.length < max && (
          <div className="flex flex-wrap gap-2">
            {free.length > 0 && (
              // Always back to its placeholder: picking adds to the list above.
              <Select value="" onValueChange={(id) => onChange([...value, id])} disabled={disabled}>
                <SelectTrigger className="min-w-56 flex-1" aria-label="Use one of your groups"><SelectValue placeholder="Use one of your groups…" /></SelectTrigger>
                <SelectContent>
                  {free.map((g) => <SelectItem key={g.id} value={g.id}>{g.name} · {KINDS[g.kind].label}, {g.choices.length}</SelectItem>)}
                </SelectContent>
              </Select>
            )}
            <Button type="button" variant="outline" onClick={onCreate} disabled={disabled}><Plus className="size-4" />New group</Button>
          </div>
        )}
      </FormSection>
    </div>
  )
}

function Arrow({ dir, name, disabled, onClick }: { dir: "up" | "down"; name: string; disabled: boolean; onClick: () => void }) {
  const Icon = dir === "up" ? ChevronUp : ChevronDown
  return (
    <button
      type="button"
      onClick={onClick}
      disabled={disabled}
      className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
      aria-label={`Move ${name} ${dir}`}
    >
      <Icon className="size-3.5" />
    </button>
  )
}
