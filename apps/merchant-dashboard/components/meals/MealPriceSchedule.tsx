"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarClock, Loader2, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormField, FormSection } from "@/components/dashboard/form"
import { describeChange, zonesOf } from "@/lib/menu/clock"
import { errorText } from "@/lib/menu/errors"
import { priceRule, type PriceDraft } from "@/lib/menu/pricing"
import type { MenuContext, MenuItem } from "@/lib/queries/menu"
import { useScheduleChange } from "@/lib/queries/menus"
import { MoneyInput } from "./MoneyInput"
import { CancelChangeButton } from "./PendingNotice"
import { PriceRuleFields } from "./PriceRuleFields"
import { WhenFields, whenBody, whenChosen, type When } from "./WhenFields"

const MAIN = "main"
const NEW_PRICE: PriceDraft = { mode: "EXACT", value: "", less: false }

/*
 * Price changes that happen later: the item's own price, everywhere that follows
 * it, or the price at one location. One at a time for each, so what will happen
 * is never a guess.
 */
export function MealPriceSchedule({ item, context }: { item: MenuItem; context: MenuContext }) {
  const router = useRouter()
  const schedule = useScheduleChange()
  const { currency } = context
  const [place, setPlace] = React.useState<string | null>(null)
  const [price, setPrice] = React.useState<PriceDraft>(NEW_PRICE)
  const [when, setWhen] = React.useState<When>({ at: "", timezone: "" })

  const waiting = [
    ...(item.pendingChange ? [{ where: "Every location", change: item.pendingChange }] : []),
    ...item.offerings.flatMap((o) => (o.pendingChange ? [{ where: o.outletName, change: o.pendingChange }] : [])),
  ]
  const outletOf = (id: string) => context.outlets.find((o) => o.id === id)
  const places = [
    ...(item.pendingChange || zonesOf(context.outlets).length === 0 ? [] : [{ id: MAIN, name: "The main price, for every location that uses it" }]),
    ...item.offerings.filter((o) => !o.pendingChange && outletOf(o.outletId)?.timezone).map((o) => ({ id: o.outletId, name: o.outletName })),
  ]
  const zones = place === null ? [] : place === MAIN ? zonesOf(context.outlets) : zonesOf([outletOf(place)!])

  function choose(id: string) {
    setPlace(id)
    setPrice(NEW_PRICE)
    setWhen({ at: "", timezone: "" })
  }

  async function save() {
    const rule = priceRule(price, currency)
    if (!rule) { toast.error("Enter the new price."); return }
    try {
      await schedule.mutateAsync({
        ...(place === MAIN ? { kind: "ITEM_PRICE" } : { kind: "OFFERING_PRICE", outletId: place! }), itemId: item.id, price: rule, ...whenBody(zones, when),
      })
      toast.success("Scheduled")
      setPlace(null)
      router.refresh()
    } catch (err) {
      toast.error(errorText(err, "Couldn't schedule it"))
    }
  }

  return (
    <FormSection icon={CalendarClock} title="Price changes to come" description="Set a new price now and have it take effect later.">
      {waiting.length > 0 && (
        <ul className="divide-y divide-border">
          {waiting.map(({ where, change }) => (
            <li key={change.id} className="flex flex-wrap items-center justify-between gap-2 py-2 first:pt-0">
              <span className="min-w-0 flex-1 basis-60 text-sm text-foreground"><span className="font-medium">{where}.</span> {describeChange(change, currency)}.</span>
              <CancelChangeButton changeId={change.id} />
            </li>
          ))}
        </ul>
      )}

      {place === null ? (
        places.length > 0 && (
          <Button type="button" variant="outline" size="sm" className="w-fit" onClick={() => choose(places[0]!.id)}><Plus className="size-4" />Schedule a price change</Button>
        )
      ) : (
        <div className="space-y-4 rounded-xl border border-border p-4">
          <FormField label="Where" required>
            <Select value={place} onValueChange={choose}>
              <SelectTrigger className="w-full" aria-label="Where"><SelectValue /></SelectTrigger>
              <SelectContent>{places.map((p) => <SelectItem key={p.id} value={p.id}>{p.name}</SelectItem>)}</SelectContent>
            </Select>
          </FormField>
          <FormField label="New price" required>
            {place === MAIN
              ? <MoneyInput currency={currency} label="New price" value={price.value} onChange={(e) => setPrice({ ...price, value: e.target.value })} className="w-44" />
              : <PriceRuleFields value={price} onChange={setPrice} currency={currency} place={outletOf(place)!.name} baseMinor={item.basePriceMinor} />}
          </FormField>
          <WhenFields zones={zones} value={when} onChange={setWhen} disabled={schedule.isPending} />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={save} disabled={schedule.isPending || !whenChosen(zones, when)}>
              {schedule.isPending && <Loader2 className="size-4 animate-spin" />}Schedule it
            </Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setPlace(null)} disabled={schedule.isPending}>Cancel</Button>
          </div>
        </div>
      )}
    </FormSection>
  )
}
