"use client"

import * as React from "react"
import { Segments } from "./Segments"
import type { AllergenPayload, DeclaredAllergen, MenuTagOption, Presence } from "@/lib/queries/menu"

/*
 * What a merchant declares about allergens. Three different answers, never
 * mixed up: NOT DECLARED (null: customers are told to ask), NONE ([]), and a
 * list, each entry "contains" or "may contain".
 *
 * A withdrawn allergen that was declared stays in the list: it is still true.
 */
interface Props {
  value    : AllergenPayload
  onChange : (value: AllergenPayload) => void
  options  : MenuTagOption[]
  /** What the saved version declares, for entries no longer offered. */
  declared : DeclaredAllergen[] | null
  /** What the declaration covers, in a sentence. */
  covers   : string
  disabled?: boolean
}

type Answer = "undeclared" | "none" | "some"

export function AllergenPicker({ value, onChange, options, declared, covers, disabled }: Props) {
  const id = React.useId()
  // "Yes, some" with nothing picked yet is not an answer: it is sent as not
  // declared, and the line below says so.
  const [some, setSome] = React.useState(!!value?.length)
  const answer: Answer = some ? "some" : value === null ? "undeclared" : "none"
  const all = [...options, ...(declared ?? []).filter((d) => !options.some((o) => o.id === d.id))]

  function choose(next: Answer) {
    setSome(next === "some")
    onChange(next === "none" ? [] : null)
  }

  function set(allergenId: string, presence: Presence | "NO") {
    const rest = (value ?? []).filter((a) => a.allergenId !== allergenId)
    const next = presence === "NO" ? rest : [...rest, { allergenId, presence }]
    onChange(next.length ? next : null)
  }

  return (
    <div className="space-y-3">
      <div className="space-y-1.5">
        <p id={id} className="text-sm font-medium text-foreground">Allergens</p>
        <Segments<Answer>
          labelledBy={id}
          value={answer}
          onChange={choose}
          disabled={disabled}
          options={[
            { value: "undeclared", label: "Not declared" },
            { value: "none", label: "None" },
            { value: "some", label: "Contains some" },
          ]}
        />
      </div>

      {answer === "some" && (options.length === 0 && all.length === 0 ? (
        <p className="rounded-xl border border-dashed border-border px-4 py-3 text-xs text-muted-foreground">
          No allergen list is set for your country yet, so there is nothing to pick from.
        </p>
      ) : (
        <ul className="divide-y divide-border rounded-xl border border-border">
          {all.map((option) => (
            <li key={option.id} className="flex flex-wrap items-center justify-between gap-2 px-3 py-2">
              <span className="min-w-0 text-sm text-foreground" title={"description" in option ? option.description ?? undefined : undefined}>{option.name}</span>
              <Segments<Presence | "NO">
                compact
                label={option.name}
                disabled={disabled}
                value={value?.find((a) => a.allergenId === option.id)?.presence ?? "NO"}
                onChange={(v) => set(option.id, v)}
                options={[
                  { value: "NO", label: "No", active: "bg-muted text-foreground" },
                  { value: "MAY_CONTAIN", label: "May contain" },
                  { value: "CONTAINS", label: "Contains" },
                ]}
              />
            </li>
          ))}
        </ul>
      ))}

      <p className="text-xs leading-relaxed text-muted-foreground">
        {answer === "none"
          ? "You are telling customers there are no listed allergens. Only choose this when the kitchen is sure."
          : value === null
            ? `${some ? "Pick at least one. Until then it" : "It"} shows as not declared, and customers are told to ask you.`
            : "“May contain” is for traces, such as a shared fryer."}{" "}
        {covers}
      </p>
    </div>
  )
}
