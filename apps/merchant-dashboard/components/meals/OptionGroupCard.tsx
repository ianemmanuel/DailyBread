import type * as React from "react"
import type { MenuCurrency } from "@/lib/menu/money"
import { choiceState, describeDelta, KINDS, ruleLabel } from "@/lib/menu/option-groups"
import type { GroupChoice, OptionGroup } from "@/lib/queries/menu"
import { cn } from "@/lib/utils"
import { ReviewNote } from "./ReviewNote"

/*
 * One option group read back the way a customer meets it: its name, whether it
 * is required and how many to pick, then each choice with its price effect.
 */
export function OptionGroupCard({ group, currency, before, actions, footer, control }: {
  group   : OptionGroup
  currency: MenuCurrency
  before ?: React.ReactNode
  actions?: React.ReactNode
  footer ?: React.ReactNode
  /** A control beside one choice, such as sold out. */
  control?: (choice: GroupChoice) => React.ReactNode
}) {
  return (
    <div className="rounded-xl border border-border bg-card">
      <div className="flex flex-wrap items-start gap-2 border-b border-border px-3 py-2.5">
        {before}
        <div className="min-w-0 flex-1 basis-40">
          <div className="flex flex-wrap items-center gap-x-2 gap-y-1">
            <h3 className="text-sm font-semibold text-foreground">{group.name}</h3>
            <span className="rounded-full bg-muted px-2 py-0.5 text-[11px] font-medium text-muted-foreground">{KINDS[group.kind].label}</span>
            <span className={cn(
              "rounded-full px-2 py-0.5 text-[11px] font-medium",
              group.required ? "bg-primary/10 text-foreground" : "bg-muted text-muted-foreground",
            )}>
              {ruleLabel(group.minSelect, group.maxSelect)}
            </span>
          </div>
          {group.description && <p className="mt-0.5 text-xs text-muted-foreground">{group.description}</p>}
        </div>
        {actions && <div className="flex shrink-0 items-center gap-1">{actions}</div>}
      </div>

      <ul className="divide-y divide-border">
        {group.choices.map((choice) => {
          const state = choiceState(choice)
          return (
            <li key={choice.id} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-1 px-3 py-1.5 text-sm">
              <span className={cn("min-w-0 truncate", state ? "text-muted-foreground" : "text-foreground")}>
                {choice.name}
                {state && <span className="ml-1.5 text-[11px]">({state})</span>}
              </span>
              <span className="flex shrink-0 items-center gap-3">
                <span className={cn("text-xs tabular-nums", choice.priceMinor < 0 ? "font-medium text-success-ink" : "text-muted-foreground")}>
                  {describeDelta(choice.priceMinor, currency)}
                </span>
                {control?.(choice)}
              </span>
            </li>
          )
        })}
      </ul>

      {(footer || group.reviewStatus === "FLAGGED" || group.reviewStatus === "MANUALLY_REJECTED") && (
        <div className="space-y-2 border-t border-border px-3 py-2">
          {footer}
          <ReviewNote review={group} effect="Items using it stay off the menu" />
        </div>
      )}
    </div>
  )
}
