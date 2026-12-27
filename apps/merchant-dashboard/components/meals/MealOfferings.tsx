"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Check, Loader2, MapPin, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormSection } from "@/components/dashboard/form"
import { cn } from "@/lib/utils"
import { errorText, isConflict } from "@/lib/menu/errors"
import { offeringChanges, offeringDraft, type OfferingDraft } from "@/lib/menu/item-form"
import type { MenuCurrency } from "@/lib/menu/money"
import { useSaveOfferings, type MenuItem, type MenuOutletOption } from "@/lib/queries/menu"
import { ConflictNotice } from "./ConflictNotice"
import { MoneyInput } from "./MoneyInput"

/** Which outlets sell an item, and an own price at any of them. */
export function OfferingFields({ outlets, value, onChange, currency, basePrice, disabled }: {
  outlets  : MenuOutletOption[]
  value    : OfferingDraft
  onChange : (value: OfferingDraft) => void
  currency : MenuCurrency
  /** The item's price as typed, shown where an outlet sets none. */
  basePrice: string
  disabled?: boolean
}) {
  const set = (outletId: string, change: Partial<OfferingDraft[string]>) =>
    onChange({ ...value, [outletId]: { ...(value[outletId] ?? { offered: false, price: "" }), ...change } })

  return (
    <div className="space-y-2">
      {outlets.map((outlet) => {
        const at = value[outlet.id]
        const offered = !!at?.offered
        return (
          <div key={outlet.id} className={cn("rounded-xl border p-3 transition-colors", offered ? "border-primary/50 bg-primary/5" : "border-border")}>
            {/* Wraps to two rows when space is short: the outlet on top, its price
                underneath, never the price squeezed beside a long name. */}
            <div className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2">
              <button
                type="button"
                aria-pressed={offered}
                disabled={disabled}
                onClick={() => set(outlet.id, { offered: !offered })}
                className="flex min-w-0 flex-1 basis-48 cursor-pointer items-center gap-3 text-left"
              >
                <span className={cn(
                  "flex size-5 shrink-0 items-center justify-center rounded-md border transition-colors",
                  offered ? "border-primary bg-primary text-primary-foreground" : "border-border",
                )}>
                  {offered && <Check className="size-3.5" />}
                </span>
                <span className="min-w-0 flex-1">
                  <span className="block truncate text-sm font-medium text-foreground" title={outlet.name}>{outlet.name}</span>
                  <span className="block truncate text-xs text-muted-foreground">{outlet.address}</span>
                </span>
              </button>

              {offered && (
                <div className="flex shrink-0 items-center gap-2 pl-8 sm:pl-0">
                  <span className="text-xs text-muted-foreground">Price here</span>
                  <MoneyInput
                    currency={currency}
                    label={`Price at ${outlet.name}`}
                    value={at.price}
                    onChange={(e) => set(outlet.id, { price: e.target.value })}
                    placeholder={basePrice || "same"}
                    disabled={disabled}
                    className="w-36"
                  />
                </div>
              )}
            </div>
          </div>
        )
      })}
    </div>
  )
}

/*
 * Where an existing item is sold: its own save. Selling it somewhere new must
 * not need, or risk, saving the whole item.
 */
export function MealOfferings({ item, outlets, currency, basePrice }: {
  item: MenuItem; outlets: MenuOutletOption[]; currency: MenuCurrency; basePrice: string
}) {
  const router = useRouter()
  const saveOfferings = useSaveOfferings(item.id)
  const [draft, setDraft] = React.useState(() => offeringDraft(item, currency))
  const [conflict, setConflict] = React.useState(false)

  const open = outlets.filter((o) => o.status !== "DECOMMISSIONED" || item.offerings.some((x) => x.outletId === o.id))
  const found = offeringChanges(item, draft, open.map((o) => o.id), currency)
  const dirty = "invalidOutletId" in found || found.changes.length > 0

  async function save() {
    if ("invalidOutletId" in found) {
      toast.error(`Enter a price for ${open.find((o) => o.id === found.invalidOutletId)?.name}, or leave it empty to use the main price.`)
      return
    }
    try {
      await saveOfferings.mutateAsync(found.changes)
      setConflict(false)
      toast.success("Saved where it's sold")
      router.refresh()
    } catch (err) {
      if (isConflict(err)) setConflict(true)
      else toast.error(errorText(err, "Couldn't save where it's sold"))
    }
  }

  return (
    <FormSection
      icon={MapPin}
      title="Where it's sold"
      description="Pick the locations that serve this item. Leave a location's price empty to use the main price."
      aside={dirty && (
        <Button type="button" size="sm" onClick={save} disabled={saveOfferings.isPending}>
          {saveOfferings.isPending ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}
          Save locations
        </Button>
      )}
    >
      {conflict && <ConflictNotice onReload={() => { setConflict(false); router.refresh() }} />}
      {open.length === 0
        ? <p className="text-sm text-muted-foreground">You have no location to sell it at yet.</p>
        : <OfferingFields outlets={open} value={draft} onChange={setDraft} currency={currency} basePrice={basePrice} disabled={saveOfferings.isPending} />}
      {dirty && <p role="status" className="text-xs text-muted-foreground">Not saved yet. This saves by itself, separately from the rest of the item.</p>}
    </FormSection>
  )
}
