"use client"

import * as React from "react"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { FormField } from "@/components/dashboard/form"
import { errorText, isConflict } from "@/lib/menu/errors"
import { fromMinorUnits, toMinorUnits } from "@/lib/menu/money"
import { addOnImpact, useCreateAddOn, useUpdateAddOn, type AddOn, type AddOnPayload, type MenuContext } from "@/lib/queries/menu"
import { AllergenPicker } from "./AllergenPicker"
import { ConflictNotice } from "./ConflictNotice"
import { useImpact } from "./ImpactDialog"
import { MoneyInput } from "./MoneyInput"
import { ReviewNote } from "./ReviewNote"

/*
 * Create or edit one add-on. It is shared: its price and its words change in
 * every group that uses it, except where a group set its own price.
 */
interface Props {
  context: MenuContext
  /** "new", the add-on being edited, or null for closed. */
  addOn  : AddOn | "new" | null
  onClose: () => void
  onSaved?: (addOn: AddOn) => void
  /** Reopens it on the latest version, after someone else changed it. */
  onReload?: () => void
}

export function AddOnSheet({ context, addOn, onClose, onSaved, onReload }: Props) {
  return (
    <Sheet open={addOn !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="flex w-full flex-col sm:max-w-xl">
        {addOn && (
          <AddOnEditor
            key={addOn === "new" ? "new" : `${addOn.id} ${addOn.updatedAt}`}
            context={context}
            addOn={addOn === "new" ? null : addOn}
            onClose={onClose}
            onSaved={onSaved}
            onReload={onReload}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function AddOnEditor({ context, addOn, onClose, onSaved, onReload }: Omit<Props, "addOn"> & { addOn: AddOn | null }) {
  const { currency, limits } = context
  const create = useCreateAddOn()
  const update = useUpdateAddOn()
  const impact = useImpact(currency, context.outlets)

  const [name, setName] = React.useState(addOn?.name ?? "")
  const [description, setDescription] = React.useState(addOn?.description ?? "")
  const [price, setPrice] = React.useState(addOn ? fromMinorUnits(addOn.priceMinor, currency) : "")
  const [allergens, setAllergens] = React.useState<AddOnPayload["allergens"]>(
    addOn?.allergens?.map((a) => ({ allergenId: a.id, presence: a.presence })) ?? null)
  const [conflict, setConflict] = React.useState(false)
  const [saving, setSaving] = React.useState(false)

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    // React bubbles a portalled form's submit up the React tree: finishing an
    // add-on must never submit the form this sheet was opened from.
    event.stopPropagation()

    const priceMinor = toMinorUnits(price, currency)
    if (!name.trim()) { toast.error("Give this add-on a name."); return }
    if (priceMinor === null) { toast.error("Enter a price, or 0 if it's free."); return }
    const body: AddOnPayload = { name: name.trim(), description: description.trim() || null, priceMinor, allergens }

    setSaving(true)
    try {
      const saved = addOn
        ? await impact.save(
          () => addOnImpact(addOn.id, { change: "SAVE", ...body, expectedUpdatedAt: addOn.updatedAt }),
          (impactKey) => update.mutateAsync({ addOnId: addOn.id, ...body, expectedUpdatedAt: addOn.updatedAt, impactKey }))
        : await create.mutateAsync(body)
      if (!saved) return
      toast.success(addOn ? "Add-on updated" : "Add-on created")
      onSaved?.(saved)
      onClose()
    } catch (err) {
      if (isConflict(err)) setConflict(true)
      else toast.error(errorText(err, "Couldn't save this add-on"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{addOn ? `Edit “${addOn.name}”` : "New add-on"}</SheetTitle>
        <SheetDescription>
          Something extra a customer can put on an item, like extra cheese. Write it once and use it in any group of add-ons.
        </SheetDescription>
      </SheetHeader>

      <form onSubmit={submit} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4">
        {conflict && <ConflictNotice onReload={onReload ?? onClose} />}
        {addOn && <ReviewNote review={addOn} effect="Customers aren't offered it" />}

        <FormField label="Name" required counter={`${name.length}/${limits.addOnName}`}>
          <Input value={name} onChange={(e) => setName(e.target.value)} maxLength={limits.addOnName} placeholder="Extra cheese" aria-label="Add-on name" autoFocus />
        </FormField>
        <FormField label="Description" counter={`${description.length}/${limits.addOnDescription}`}>
          <Input value={description} onChange={(e) => setDescription(e.target.value)} maxLength={limits.addOnDescription} placeholder="Optional, e.g. 30 g of mozzarella" aria-label="Add-on description" />
        </FormField>
        <FormField label="Price" required hint="What it adds to an item. A group can set its own price for it.">
          <MoneyInput currency={currency} label="Add-on price" value={price} onChange={(e) => setPrice(e.target.value)} />
        </FormField>
        <AllergenPicker
          value={allergens}
          onChange={setAllergens}
          options={context.allergens}
          declared={addOn?.allergens ?? null}
          covers="This is about the add-on itself, not the items it goes on."
          disabled={saving}
        />

        {addOn && addOn.groups.length > 0 && (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Used in {addOn.groups.map((g) => g.name).join(", ")}. A change here reaches every item using them.
          </p>
        )}

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {addOn ? "Save add-on" : "Create add-on"}
          </Button>
        </div>
      </form>
      {impact.dialog}
    </>
  )
}
