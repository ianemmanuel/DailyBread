"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { ChevronDown, ChevronUp, CirclePlus, Eye, EyeOff, LayoutList, Loader2, SlidersHorizontal, UtensilsCrossed } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormSection } from "@/components/dashboard/form"
import { errorText, isConflict } from "@/lib/menu/errors"
import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import { customerState } from "@/lib/menu/listing"
import { outletTime } from "@/lib/outlets/trading"
import type { MenuItem } from "@/lib/queries/menu"
import { useArrangeSections, useMoveOffering, type OutletChoice, type OutletMenu, type SectionArrangement } from "@/lib/queries/menus"
import { CustomerStateNote } from "../meals/CustomerStateNote"
import { MissingNote } from "../meals/MealOutletAvailability"
import { SoldOutControl } from "../meals/SoldOutControl"

/*
 * What one location sells, as it sells it: what it is out of, and how it orders
 * the merchant's sections. Whoever works there marks things sold out; only
 * someone who writes the menu arranges it.
 */
export function OutletMenuView({ menu, currency, canArrange, canSellOut }: {
  menu: OutletMenu; currency: MenuCurrency; canArrange: boolean; canSellOut: boolean
}) {
  const { outlet, sections, items } = menu
  const locked = !canSellOut || outlet.status === "DECOMMISSIONED"
  const at = (i: MenuItem) => i.offerings[0]!
  const sectionOf = (i: MenuItem) => at(i).sectionId ?? i.section?.id ?? null
  const groups = [...sections, { id: null, name: "Not in a section", heading: "Not in a section", hidden: false }]
    .map((s) => ({ ...s, items: items.filter((i) => sectionOf(i) === s.id).sort((a, b) => a.position - b.position) }))
    .filter((s) => s.items.length > 0)

  return (
    <div className="space-y-4">
      <Now menu={menu} />
      <FormSection icon={UtensilsCrossed} title="Items" description="Mark something sold out here without touching your other locations. Customers still see it, greyed out.">
        {groups.length === 0 && <p className="text-sm text-muted-foreground">Nothing is sold here yet. Choose this location on an item, under Where it&apos;s sold.</p>}
        {groups.map((s) => (
          <section key={s.id ?? "none"} className="space-y-1">
            <h3 className="text-xs font-medium text-muted-foreground">{s.name}{s.hidden && " (hidden here)"}{s.heading !== s.name && ` (customers read “${s.heading}” while its name is reviewed)`}</h3>
            <ul className="divide-y divide-border">
              {s.items.map((i) => (
                <li key={i.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 py-2.5">
                  <div className="min-w-0 flex-1 basis-52 pt-1">
                    <Link href={`/meals/${i.id}`} className="block truncate text-sm font-medium text-foreground hover:underline">{i.name}</Link>
                    <p className="text-xs tabular-nums text-muted-foreground">
                      {formatPrice(at(i).listPriceMinor, currency)}{i.isCombo && " · combo"}{i.status !== "ACTIVE" && ` · ${i.status === "DRAFT" ? "draft, not on the menu" : "archived"}`}
                    </p>
                    <CustomerStateNote offering={at(i)} timezone={outlet.timezone} />
                    <MissingNote missing={at(i).missing} />
                  </div>
                  {canArrange && <SectionHere item={i} outletId={outlet.id} sections={sections} />}
                  <SoldOutControl outlet={outlet} what="offerings" id={at(i).id} name={i.name} isAvailable={at(i).isAvailable} soldOutUntil={at(i).soldOutUntil} locked={locked} />
                </li>
              ))}
            </ul>
          </section>
        ))}
      </FormSection>

      <Choices icon={SlidersHorizontal} title="Choices" description="Sizes, sides and sauces. One that is sold out here can't be picked on any item here."
        list={menu.choices} what="modifier-options" outlet={outlet} locked={locked} />
      <Choices icon={CirclePlus} title="Add-ons" description="Extras that are sold out here are left out here. The items themselves keep selling."
        list={menu.addOns} what="add-ons" outlet={outlet} locked={locked} />

      {canArrange && sections.length > 0 && <Arrange key={JSON.stringify(menu.arrangement)} menu={menu} />}
    </div>
  )
}

/** What customers find here now: whether they are offered the place, and by what menus. */
function Now({ menu }: { menu: OutletMenu }) {
  const { outlet, menus } = menu
  const seen = menu.items.map((i) => customerState(i.offerings[0]!, outlet.timezone).kind)
  const listed = seen.filter((k) => k !== "hidden").length, selling = seen.filter((k) => k === "selling").length
  const at = (iso: string) => outletTime(iso, outlet.timezone!)
  return (
    <FormSection icon={Eye} title="What customers see now" description={
      !menu.isTrading ? "Customers aren't offered this location at the moment. Its own page says what is missing."
        : listed === 0 ? "Nothing here is shown to customers, so they don't find this location."
        : `${menu.isOpenNow ? "Open" : "Closed at the moment"}. Customers see ${listed} item${listed === 1 ? "" : "s"}, and ${menu.isOpenNow ? "can order" : "could order"} ${selling === listed ? "all of them" : `${selling} of them`} now${menu.isOpenNow ? "" : " if it were open"}.`
    }>
      {!menu.governedByMenus ? (
        <p className="text-sm text-muted-foreground">No menu has been published here, so everything it offers is on sale whenever it is open.</p>
      ) : menus.length === 0 ? (
        <p className="text-sm text-foreground">This location sells by its menus and none is published now, so it sells nothing. Publish one to sell again.</p>
      ) : (
        <ul className="space-y-1 text-sm text-foreground">
          {menus.map((m) => (
            <li key={m.id}>
              <span className="font-medium">{m.name}:</span>{" "}
              {!m.serving ? "this location's local time isn't set up yet"
                : m.serving.now ? `on now${m.serving.until ? ` until ${at(m.serving.until)}` : ""}`
                : m.serving.nextAt ? `next ${at(m.serving.nextAt)}` : "no time is coming up"}
              {m.heading !== m.name && <span className="text-muted-foreground"> (customers read “{m.heading}” while its words are reviewed)</span>}
            </li>
          ))}
        </ul>
      )}
    </FormSection>
  )
}

function Choices({ icon, title, description, list, what, outlet, locked }: {
  icon: React.ElementType; title: string; description: string; list: OutletChoice[]; what: "modifier-options" | "add-ons"; outlet: OutletMenu["outlet"]; locked: boolean
}) {
  if (list.length === 0) return null
  return (
    <FormSection icon={icon} title={title} description={description}>
      <ul className="divide-y divide-border">
        {list.map((c) => (
          <li key={c.id} className="flex flex-wrap items-start justify-between gap-x-3 gap-y-2 py-2.5 first:pt-0 last:pb-0">
            <span className="min-w-0 flex-1 basis-40 pt-1">
              <span className="block truncate text-sm text-foreground">{c.name}</span>
              {c.groupName && <span className="block truncate text-xs text-muted-foreground">{c.groupName}</span>}
            </span>
            {c.soldOutEverywhere
              ? <span className="pt-1 text-xs text-muted-foreground">Sold out at every location</span>
              : <SoldOutControl outlet={outlet} what={what} id={c.id} name={c.name} isAvailable={c.isAvailable} soldOutUntil={c.soldOutUntil} locked={locked} />}
          </li>
        ))}
      </ul>
    </FormSection>
  )
}

const OWN = "own"

/** The section an item is in at this outlet only. */
function SectionHere({ item, outletId, sections }: { item: MenuItem; outletId: string; sections: OutletMenu["sections"] }) {
  const router = useRouter()
  const move = useMoveOffering(outletId)
  const offering = item.offerings[0]!
  async function change(value: string) {
    try {
      await move.mutateAsync({ offeringId: offering.id, sectionId: value === OWN ? null : value, expected: offering.sectionId })
    } catch (err) {
      toast.error(errorText(err, "Couldn't move it"))
    }
    router.refresh()
  }
  if (sections.length === 0) return null
  return (
    <Select value={offering.sectionId ?? OWN} onValueChange={change} disabled={move.isPending}>
      <SelectTrigger size="sm" className="w-48" aria-label={`Section of ${item.name} here`}><SelectValue /></SelectTrigger>
      <SelectContent>
        <SelectItem value={OWN}>Usual section{item.section ? ` (${item.section.name})` : ""}</SelectItem>
        {sections.filter((s) => s.id !== item.section?.id || s.id === offering.sectionId).map((s) => <SelectItem key={s.id} value={s.id}>{s.name}</SelectItem>)}
      </SelectContent>
    </Select>
  )
}

/** The order of the sections here, and those this outlet does not show. */
function Arrange({ menu }: { menu: OutletMenu }) {
  const router = useRouter()
  const save = useArrangeSections(menu.outlet.id)
  const [list, setList] = React.useState(menu.sections)
  const [own, setOwn] = React.useState(menu.arrangement.order !== null)
  const want: SectionArrangement = { order: own ? list.map((s) => s.id) : null, hidden: list.filter((s) => s.hidden).map((s) => s.id) }
  const dirty = JSON.stringify([want.order, [...want.hidden].sort()]) !== JSON.stringify([menu.arrangement.order, [...menu.arrangement.hidden].sort()])

  function move(index: number, delta: number) {
    const next = [...list]
    ;[next[index], next[index + delta]] = [next[index + delta]!, next[index]!]
    setList(next)
    setOwn(true)
  }
  async function submit(body: SectionArrangement) {
    try {
      await save.mutateAsync({ ...body, expected: menu.arrangement })
      toast.success("Saved for this location")
    } catch (err) {
      toast.error(errorText(err, "Couldn't save the order"))
      if (!isConflict(err)) return
    }
    router.refresh()
  }

  return (
    <FormSection icon={LayoutList} title="Sections here" description="This location's order, for every menu it serves. Customers see it this way. Items in a hidden section aren't shown here."
      aside={dirty && <Button type="button" size="sm" onClick={() => submit(want)} disabled={save.isPending}>{save.isPending && <Loader2 className="size-4 animate-spin" />}Save order</Button>}>
      <ol className="divide-y divide-border">
        {list.map((s, index) => (
          <li key={s.id} className="flex items-center gap-3 py-2">
            <div className="flex flex-col">
              {([["up", -1, ChevronUp, index === 0], ["down", 1, ChevronDown, index === list.length - 1]] as const).map(([dir, delta, Icon, end]) => (
                <button key={dir} type="button" disabled={save.isPending || end} onClick={() => move(index, delta)} aria-label={`Move ${s.name} ${dir}`}
                  className="cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"><Icon className="size-3.5" /></button>
              ))}
            </div>
            <span className={s.hidden ? "min-w-0 flex-1 truncate text-sm text-muted-foreground line-through" : "min-w-0 flex-1 truncate text-sm text-foreground"}>{s.name}</span>
            <Button type="button" variant="ghost" size="sm" disabled={save.isPending} onClick={() => setList(list.map((x) => (x.id === s.id ? { ...x, hidden: !x.hidden } : x)))}>
              {s.hidden ? <><Eye className="size-3.5" />Show</> : <><EyeOff className="size-3.5" />Hide</>}<span className="sr-only"> {s.name} here</span>
            </Button>
          </li>
        ))}
      </ol>
      {menu.arrangement.order !== null && (
        <Button type="button" variant="ghost" size="sm" className="w-fit" disabled={save.isPending} onClick={() => submit({ order: null, hidden: menu.arrangement.hidden })}>Go back to your usual order</Button>
      )}
    </FormSection>
  )
}
