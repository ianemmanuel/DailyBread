"use client"

import * as React from "react"
import { toast } from "sonner"
import { Archive, ArchiveRestore, CirclePlus, Pencil, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Skeleton } from "@/components/ui/skeleton"
import { errorText } from "@/lib/menu/errors"
import { formatPrice } from "@/lib/menu/money"
import {
  addOnImpact, useAddOns, useArchiveAddOn, useSetAddOnAvailability, type AddOn, type MenuContext,
} from "@/lib/queries/menu"
import { AddOnSheet } from "./AddOnSheet"
import { useImpact } from "./ImpactDialog"
import { LoadFailed } from "./LoadFailed"
import { ReviewNote } from "./ReviewNote"
import { AvailabilityToggle, Segments } from "./Segments"

/** The merchant's add-ons: what each costs, where it is used, and sold out. */
export function AddOnLibrary({ context }: { context: MenuContext }) {
  const [archived, setArchived] = React.useState(false)
  const { data: addOns, isLoading, error, refetch } = useAddOns(archived)
  const [open, setOpen] = React.useState<AddOn | "new" | null>(null)
  const archive = useArchiveAddOn()
  const setAvailability = useSetAddOnAvailability()
  const impact = useImpact(context.currency, context.outlets)
  const { author, soldOutEverywhere } = context.capabilities

  async function reload() {
    const { data } = await refetch()
    setOpen((was) => data?.find((a) => was !== null && was !== "new" && a.id === was.id) ?? null)
  }

  async function toggle(addOn: AddOn, isAvailable: boolean) {
    try {
      await setAvailability.mutateAsync({ addOnId: addOn.id, isAvailable })
      toast.success(isAvailable ? `“${addOn.name}” is available again` : `“${addOn.name}” is sold out everywhere`)
    } catch (err) {
      toast.error(errorText(err, "Couldn't change availability"))
    }
  }

  async function move(addOn: AddOn) {
    const body = { expectedUpdatedAt: addOn.updatedAt }
    try {
      const saved = await impact.save(
        () => addOnImpact(addOn.id, { change: archived ? "RESTORE" : "ARCHIVE", ...body }),
        (impactKey) => archive.mutateAsync({ addOnId: addOn.id, archive: !archived, ...body, impactKey }))
      if (saved) toast.success(archived ? `“${addOn.name}” is back` : `“${addOn.name}” archived. Customers are no longer offered it.`)
    } catch (err) {
      toast.error(errorText(err, "Something went wrong"))
      void refetch()
    }
  }

  return (
    <div className="space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <Segments
          compact
          label="Which add-ons"
          value={archived ? "archived" : "current"}
          onChange={(v) => setArchived(v === "archived")}
          options={[{ value: "current", label: "In use" }, { value: "archived", label: "Archived" }]}
        />
        {author && <Button type="button" size="sm" onClick={() => setOpen("new")}><Plus className="size-4" />New add-on</Button>}
      </div>

      {isLoading ? (
        <div className="space-y-3"><Skeleton className="h-24 w-full" /><Skeleton className="h-24 w-full" /></div>
      ) : error || !addOns ? (
        <LoadFailed what="add-ons" onRetry={() => void refetch()} />
      ) : addOns.length === 0 ? (
        <div className="dash-card flex flex-col items-center gap-3 px-6 py-12 text-center">
          <div className="flex size-10 items-center justify-center rounded-xl bg-primary/10"><CirclePlus className="size-5 text-primary" /></div>
          <p className="text-sm font-medium text-foreground">{archived ? "Nothing archived" : "No add-ons yet"}</p>
          {!archived && (
            <p className="mx-auto max-w-md text-sm leading-relaxed text-muted-foreground">
              Create one, like extra cheese, then put it in a group of add-ons under Options and use that group on any item.
            </p>
          )}
        </div>
      ) : (
        <ul className="space-y-3">
          {addOns.map((addOn) => (
            <li key={addOn.id} className="dash-card space-y-3 p-4">
              <div className="flex flex-wrap items-start justify-between gap-3">
                <div className="min-w-0 flex-1 basis-48">
                  <h2 className="text-sm font-semibold text-foreground">
                    {addOn.name} <span className="font-normal tabular-nums text-muted-foreground">+{formatPrice(addOn.priceMinor, context.currency)}</span>
                  </h2>
                  {addOn.description && <p className="mt-0.5 text-xs text-muted-foreground">{addOn.description}</p>}
                  <p className="mt-1 text-xs text-muted-foreground">
                    {addOn.groups.length === 0 ? "Not in any group, so customers don't see it" : `In ${addOn.groups.map((g) => g.name).join(", ")}`}
                    {" · "}
                    {addOn.allergens === null
                      ? "Allergens not declared"
                      : addOn.allergens.length === 0
                        ? "No allergens"
                        : addOn.allergens.map((a) => `${a.presence === "CONTAINS" ? "contains" : "may contain"} ${a.name}`).join(", ")}
                  </p>
                </div>
                <div className="flex shrink-0 flex-wrap items-center gap-2">
                  {!archived && soldOutEverywhere && (
                    <AvailabilityToggle name={addOn.name} isAvailable={addOn.isAvailable} disabled={setAvailability.isPending} onChange={(v) => toggle(addOn, v)} />
                  )}
                  {!archived && !soldOutEverywhere && !addOn.isAvailable && <span className="text-xs text-muted-foreground">Sold out</span>}
                  {author && !archived && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => setOpen(addOn)}>
                      <Pencil className="size-3.5" />Edit<span className="sr-only"> {addOn.name}</span>
                    </Button>
                  )}
                  {author && (
                    <Button type="button" variant="ghost" size="sm" onClick={() => move(addOn)} disabled={archive.isPending}>
                      {archived ? <ArchiveRestore className="size-3.5" /> : <Archive className="size-3.5" />}
                      {archived ? "Bring back" : "Archive"}<span className="sr-only"> {addOn.name}</span>
                    </Button>
                  )}
                </div>
              </div>
              <ReviewNote review={addOn} effect="Customers aren't offered it" />
            </li>
          ))}
        </ul>
      )}

      <AddOnSheet context={context} addOn={open} onClose={() => setOpen(null)} onReload={reload} />
      {impact.dialog}
    </div>
  )
}
