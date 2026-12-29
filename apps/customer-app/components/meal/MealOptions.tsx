"use client"

import { useState } from "react"
import Image from "next/image"
import { CircleAlert, Check } from "lucide-react"
import type { CustomerCurrency, StorefrontModifierGroup, StorefrontPart } from "@repo/types/customer-app"

import { PriceSummary } from "@/components/meal/PriceSummary"
import { useMealQuote } from "@/components/meal/useMealQuote"
import { allergenLine } from "@/lib/meal/allergens"
import { canPick, NOTHING_CHOSEN, previewChoice, quoteLine, type MealChoice, type PartPick } from "@/lib/meal/combo"
import { groupState, selectionRule, toggleOption, type GroupState } from "@/lib/meal/selection"
import { cn } from "@/lib/utils"

/*
 * What can be chosen on a meal, and what that costs. Never a basket: there are no
 * orders yet.
 *
 * The rules drawn here are in `lib/meal/selection.ts` and `lib/meal/combo.ts`;
 * the price and the verdict are the server's (`useMealQuote`).
 *
 * - a group with `maxSelect` 1 is a radio group (choosing swaps); anything
 *   else is checkboxes, and the unchosen ones disable at the maximum;
 * - a part of a combo is a radio group of items, and the picked item's own
 *   groups open beneath it;
 * - nothing starts selected, and an optional single choice can be cleared;
 * - every price string that renders on the SERVER arrives pre-formatted, and a
 *   client-formatted figure renders only after an answer, so `Intl` in the
 *   browser can never disagree with `Intl` on the server during hydration.
 */
export interface MealOptionsProps {
  mealId        : string
  outletId      : string
  citySlug      : string
  timeZone      : string
  groups        : StorefrontModifierGroup[]
  parts         : StorefrontPart[]
  /** optionId, or slotId:itemId → "+KSh 200", formatted by the server. */
  priceLabels   : Record<string, string>
  /** The outlet's price before any offer (`wasPriceMinor ?? priceMinor`). */
  listPriceMinor: number
  listPriceLabel: string
  currency      : CustomerCurrency
  /** The OUTLET's name — the place this price belongs to. */
  outletName    : string
  /** When it can next be had, for a meal that cannot be had now. */
  fulfilAt      : string | null
  /** Whether a quote can say anything: false when nobody knows when it is back. */
  canQuote      : boolean
}

export function MealOptions(props: MealOptionsProps) {
  const { groups, parts, priceLabels, listPriceMinor, outletName } = props
  const [choice, setChoice] = useState<MealChoice>(NOTHING_CHOSEN)
  const preview = previewChoice(listPriceMinor, groups, parts, choice)
  const quote = useMealQuote({
    citySlug: props.citySlug, outletId: props.outletId, fulfilAt: props.fulfilAt, pageListMinor: listPriceMinor,
    line: props.canQuote && preview.missing.length === 0 ? quoteLine(props.mealId, choice) : null,
  })

  const setGroup = (group: StorefrontModifierGroup, optionId: string | null) =>
    setChoice((prev) => ({
      ...prev,
      choices: { ...prev.choices, [group.id]: optionId === null ? [] : toggleOption(group, prev.choices[group.id] ?? [], optionId) },
    }))
  const setPick = (slotId: string, pick: PartPick | null) =>
    setChoice((prev) => {
      const picks = { ...prev.picks }
      if (pick) picks[slotId] = pick
      else delete picks[slotId]
      return { ...prev, picks }
    })

  const nothingToChoose = groups.length === 0 && parts.length === 0
  const summary = (
    <PriceSummary
      quote={quote} preview={preview} fulfilAt={props.fulfilAt} timeZone={props.timeZone}
      listPriceLabel={props.listPriceLabel} currency={props.currency} outletName={outletName}
      onReset={() => setChoice(NOTHING_CHOSEN)}
    />
  )
  if (nothingToChoose) return <div className="max-w-md">{summary}</div>

  return (
    <section aria-labelledby="meal-options" className="space-y-5">
      {/* A merchant's own group names are labels beneath this, never the
          heading of the page's choices. */}
      <div className="space-y-1">
        <h2 id="meal-options" className="heading-lg text-foreground">{parts.length > 0 ? "Make it yours" : "Options"}</h2>
        <p className="text-sm text-muted-foreground">
          The choices {outletName} offers on this meal. Try them to see the price.
        </p>
      </div>

      {/* Groups take the width; the summary sits beside them from lg up and
          stays in view while the list scrolls. On a phone it follows them. */}
      <div className="grid gap-6 lg:grid-cols-[minmax(0,1fr)_20rem] lg:items-start xl:grid-cols-[minmax(0,1fr)_22rem]">
        <div className="grid gap-4 xl:grid-cols-2 xl:items-start">
          {parts.map((part) => (
            <ComboPart key={part.id} part={part} pick={choice.picks[part.id] ?? null} priceLabels={priceLabels}
              onPick={(pick) => setPick(part.id, pick)} />
          ))}
          {groups.map((group) => (
            <OptionGroup
              key={group.id}
              group={group}
              chosen={choice.choices[group.id] ?? []}
              priceLabels={priceLabels}
              onChoose={(optionId) => setGroup(group, optionId)}
              onClear={() => setGroup(group, null)}
            />
          ))}
        </div>

        {summary}
      </div>
    </section>
  )
}

/** One part of a combo: which item, and then that item's own choices. */
function ComboPart({ part, pick, priceLabels, onPick }: {
  part       : StorefrontPart
  pick       : PartPick | null
  priceLabels: Record<string, string>
  onPick     : (pick: PartPick | null) => void
}) {
  const picked = part.items.find((i) => i.id === pick?.itemId) ?? null
  return (
    <div className="space-y-3">
      <fieldset className="surface min-w-0 space-y-3 p-4">
        <legend className="float-left flex w-full items-start justify-between gap-3">
          <span className="min-w-0 break-words text-base font-medium text-foreground">{part.name}</span>
          <span className={cn("shrink-0", part.isRequired ? "chip-brand" : "chip-muted")}>
            {part.isRequired ? "Required · choose 1" : "Optional"}
          </span>
        </legend>
        <ul className="clear-both space-y-1.5">
          {part.items.map((item) => {
            const allowed = canPick(item)
            return (
              <Choice
                key={item.id}
                id={`part-${part.id}-${item.id}`}
                name={`part-${part.id}`}
                single
                checked={pick?.itemId === item.id}
                disabled={!allowed}
                available={allowed}
                label={item.name}
                note={[item.description, allergenLine(item.allergens)].filter(Boolean).join(" · ") || null}
                imageUrl={item.image?.url ?? null}
                price={priceLabels[`${part.id}:${item.id}`]}
                onChange={() => onPick({ itemId: item.id, choices: {} })}
              />
            )
          })}
        </ul>
        {pick && !part.isRequired && <ClearButton of={part.name} onClear={() => onPick(null)} />}
      </fieldset>

      {pick && picked?.modifierGroups.map((group) => (
        <div key={group.id} className="pl-4">
          <OptionGroup
            group={group}
            within={part.id}
            chosen={pick.choices[group.id] ?? []}
            priceLabels={priceLabels}
            onChoose={(optionId) => onPick({
              ...pick, choices: { ...pick.choices, [group.id]: toggleOption(group, pick.choices[group.id] ?? [], optionId) },
            })}
            onClear={() => onPick({ ...pick, choices: { ...pick.choices, [group.id]: [] } })}
          />
        </div>
      ))}
    </div>
  )
}

function OptionGroup({ group, within = "meal", chosen, priceLabels, onChoose, onClear }: {
  group      : StorefrontModifierGroup
  /** Two parts may offer one group: this keeps their inputs apart. */
  within?    : string
  chosen     : readonly string[]
  priceLabels: Record<string, string>
  onChoose   : (optionId: string) => void
  onClear    : () => void
}) {
  const single = group.maxSelect === 1
  const state = groupState(group, chosen)
  const atMax = chosen.length >= group.maxSelect
  const key = `${within}-${group.id}`

  return (
    <fieldset
      className="surface min-w-0 space-y-3 p-4"
      // The rule is inside the legend already; only the note is extra.
      aria-describedby={group.description ? `group-${key}-description` : undefined}
    >
      {/* The legend must be the fieldset's FIRST child to name the group.
          It carries the merchant's group name exactly as written. */}
      <legend className="float-left flex w-full items-start justify-between gap-3">
        <span className="min-w-0 break-words text-base font-medium text-foreground">{group.name}</span>
        <span className={cn("shrink-0", group.isRequired ? "chip-brand" : "chip-muted")}>
          {selectionRule(group)}
        </span>
      </legend>
      {group.description && (
        <p id={`group-${key}-description`} className="clear-both text-sm text-muted-foreground">{group.description}</p>
      )}

      <ul className="clear-both space-y-1.5">
        {group.options.map((option) => {
          const checked = chosen.includes(option.id)
          return (
            <Choice
              key={option.id}
              id={`option-${key}-${option.id}`}
              name={single ? `group-${key}` : undefined}
              single={single}
              checked={checked}
              disabled={!option.isAvailable || (!single && atMax && !checked)}
              available={option.isAvailable}
              label={option.name}
              note={allergenLine(option.allergens)}
              price={priceLabels[option.id]}
              onChange={() => onChoose(option.id)}
            />
          )
        })}
      </ul>

      <div className="flex min-h-5 items-center justify-between gap-3 text-xs">
        <GroupStatus state={state} />
        {chosen.length > 0 && <ClearButton of={group.name} onClear={onClear} />}
      </div>
    </fieldset>
  )
}

function Choice({ id, name, single, checked, disabled, available, label, note, imageUrl, price, onChange }: {
  id       : string
  name?    : string
  single   : boolean
  checked  : boolean
  disabled : boolean
  available: boolean
  label    : string
  note     : string | null
  imageUrl?: string | null
  price    : string | undefined
  onChange : () => void
}) {
  return (
    <li>
      <label
        htmlFor={id}
        className={cn(
          "flex items-center gap-3 rounded-lg border border-border px-3 py-2.5 text-sm transition-colors",
          "has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-ring",
          disabled ? "cursor-not-allowed opacity-60" : "cursor-pointer hover:bg-muted/60",
          checked && "border-primary bg-primary-subtle/50",
        )}
      >
        <input
          id={id}
          type={single ? "radio" : "checkbox"}
          name={name}
          checked={checked}
          disabled={disabled}
          onChange={onChange}
          className="size-4 shrink-0 cursor-pointer accent-primary disabled:cursor-not-allowed"
        />
        {imageUrl && (
          <span className="photo-frame relative size-10 shrink-0 rounded-md">
            <Image src={imageUrl} alt="" fill className="object-cover" sizes="40px" />
          </span>
        )}
        <span className="min-w-0 flex-1 break-words">
          <span className={available ? "text-foreground" : "line-through"}>{label}</span>
          {note && <span className="block text-xs text-muted-foreground">{note}</span>}
        </span>
        <span className="price shrink-0 text-muted-foreground">{available ? price : "Unavailable"}</span>
      </label>
    </li>
  )
}

function ClearButton({ of, onClear }: { of: string; onClear: () => void }) {
  return (
    <button
      type="button"
      onClick={onClear}
      className="cursor-pointer rounded-sm text-xs font-medium text-muted-foreground outline-none hover:text-foreground focus-visible:ring-2 focus-visible:ring-ring"
    >
      Clear<span className="sr-only"> {of}</span>
    </button>
  )
}

function GroupStatus({ state }: { state: GroupState }) {
  switch (state.kind) {
    case "blocked":
      // The icon carries the warning colour; the words stay foreground, as
      // the market bar does, because the token fails AA as small text.
      return (
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <CircleAlert aria-hidden className="size-3.5 text-warning" />
          Not enough choices are available right now
        </span>
      )
    case "needs":
      return <span className="text-muted-foreground">Choose {state.remaining} more</span>
    case "complete":
      return (
        <span className="inline-flex items-center gap-1 font-medium text-foreground">
          <Check aria-hidden className="size-3.5 text-success" />
          {state.canAddMore ? "Chosen — you can add more" : "Chosen"}
        </span>
      )
    case "optional":
      return <span className="text-muted-foreground">Optional</span>
  }
}
