"use client"

import * as React from "react"
import { AlertTriangle, ArrowRight } from "lucide-react"
import {
  AlertDialog, AlertDialogAction, AlertDialogCancel, AlertDialogContent,
  AlertDialogDescription, AlertDialogFooter, AlertDialogHeader, AlertDialogTitle,
} from "@/components/ui/alert-dialog"
import { errorCode } from "@/lib/menu/errors"
import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import type { Impact, MenuOutletOption } from "@/lib/queries/menu"

/*
 * Changing something several items share: an option group or an add-on.
 *
 * The backend works out what the change does, and its save is refused without
 * the key of exactly that answer. So: ask, show, confirm, save. When it is no
 * longer true at the moment of saving, the merchant looks at it again.
 */

interface Shown { impact: Impact; changed: boolean; answer: (go: boolean) => void }

export function useImpact(currency: MenuCurrency, outlets: MenuOutletOption[]) {
  const [shown, setShown] = React.useState<Shown | null>(null)

  /** The saved thing, or null when the merchant decided against it. */
  async function save<T>(preview: () => Promise<Impact>, write: (impactKey: string) => Promise<T>): Promise<T | null> {
    let changed = false
    for (;;) {
      const impact = await preview()
      if (impact.confirmationRequired || impact.blocked) {
        const go = await new Promise<boolean>((answer) => setShown({ impact, changed, answer }))
        setShown(null)
        if (!go) return null
      }
      try {
        return await write(impact.confirmationRequired ? impact.impactKey : "")
      } catch (err) {
        if (!["IMPACT_CHANGED", "IMPACT_CONFIRMATION_REQUIRED"].includes(errorCode(err) ?? "")) throw err
        changed = true
      }
    }
  }

  const dialog = shown && <ImpactDialog {...shown} currency={currency} outlets={outlets} />
  return { save, dialog }
}

const STATUS: Record<string, string> = { DRAFT: "draft", ARCHIVED: "archived" }

export function ImpactDialog({ impact, changed, answer, currency, outlets }: Shown & { currency: MenuCurrency; outlets: MenuOutletOption[] }) {
  const { items, prices, blocked } = impact
  const outletName = (id: string) => outlets.find((o) => o.id === id)?.name ?? "another location"
  const money = (minor: number | null) => (minor === null ? null : formatPrice(minor, currency))

  return (
    <AlertDialog open onOpenChange={(open) => !open && answer(false)}>
      <AlertDialogContent className="max-h-[85vh] overflow-y-auto">
        <AlertDialogHeader>
          <AlertDialogTitle>
            {blocked ? "This change can't be saved" : `This changes ${items.length} item${items.length === 1 ? "" : "s"}`}
          </AlertDialogTitle>
          <AlertDialogDescription>
            {blocked
              ? "It would leave an item on your menu that customers can't order. Fix what is marked below, then save again."
              : changed
                ? "What this affects changed while you were looking. Check it again before you save."
                : "Every item below uses it, everywhere you sell them. Check them before you save."}
          </AlertDialogDescription>
        </AlertDialogHeader>

        {prices.length > 0 && (
          <section className="space-y-1.5">
            <h3 className="text-sm font-medium text-foreground">Prices</h3>
            <ul className="space-y-1 text-sm">
              {prices.map((p, i) => (
                <li key={i} className="flex flex-wrap items-baseline justify-between gap-x-3">
                  <span className="min-w-0 text-foreground">{p.choice} <span className="text-xs text-muted-foreground">in {p.group}</span></span>
                  <span className="flex items-center gap-1.5 text-xs tabular-nums text-muted-foreground">
                    {money(p.beforeMinor) ?? "not offered"}
                    <ArrowRight aria-label="becomes" className="size-3" />
                    <span className="font-medium text-foreground">{money(p.afterMinor) ?? "no longer offered"}</span>
                  </span>
                </li>
              ))}
            </ul>
          </section>
        )}

        <section className="space-y-1.5">
          <h3 className="text-sm font-medium text-foreground">Items</h3>
          <ul className="space-y-2">
            {items.map((item) => (
              <li key={item.id} className="rounded-lg border border-border px-3 py-2 text-sm">
                <p className="font-medium text-foreground">
                  {item.name}
                  {STATUS[item.status] && <span className="ml-1.5 text-xs font-normal text-muted-foreground">({STATUS[item.status]})</span>}
                </p>
                <p className="mt-0.5 text-xs text-muted-foreground">
                  {item.outlets.length === 0
                    ? "Not sold anywhere yet"
                    : item.outlets.map((o) => `${outletName(o.outletId)} ${formatPrice(o.priceMinor, currency)}`).join(" · ")}
                </p>
                {item.lowestBeforeMinor !== item.lowestAfterMinor && (
                  <p className="mt-0.5 text-xs text-muted-foreground">
                    Least a customer can pay: {formatPrice(item.lowestBeforeMinor, currency)} → {formatPrice(item.lowestAfterMinor, currency)}
                  </p>
                )}
                {item.problem && (
                  <p className="mt-1 flex items-start gap-1.5 text-xs text-destructive">
                    <AlertTriangle className="mt-0.5 size-3 shrink-0" />
                    {item.problem.message}
                  </p>
                )}
              </li>
            ))}
          </ul>
        </section>

        <AlertDialogFooter>
          <AlertDialogCancel>{blocked ? "Back to editing" : "Cancel"}</AlertDialogCancel>
          {!blocked && <AlertDialogAction onClick={() => answer(true)}>Save for all of them</AlertDialogAction>}
        </AlertDialogFooter>
      </AlertDialogContent>
    </AlertDialog>
  )
}
