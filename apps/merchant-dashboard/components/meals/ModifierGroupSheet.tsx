"use client"

import * as React from "react"
import { toast } from "sonner"
import { ChevronDown, ChevronUp, Loader2, Plus, Trash2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import { errorText, isConflict } from "@/lib/menu/errors"
import { formatPrice, type MenuCurrency } from "@/lib/menu/money"
import {
  addOnChoice, describeDelta, draftOf, emptyChoice, emptyGroup, groupPayload, joinDelta, KINDS, ruleSentence, selectionOf,
  type DeltaKind, type DraftGroup, type OwnChoice,
} from "@/lib/menu/option-groups"
import {
  groupImpact, useAddOns, useCreateGroup, useUpdateGroup, type GroupKind, type LibraryGroup, type MenuContext,
} from "@/lib/queries/menu"
import { cn } from "@/lib/utils"
import { AddOnSheet } from "./AddOnSheet"
import { ConflictNotice } from "./ConflictNotice"
import { useImpact } from "./ImpactDialog"
import { MoneyInput } from "./MoneyInput"
import { ReviewNote } from "./ReviewNote"
import { Segments } from "./Segments"

/*
 * Create or edit one option group. It saves by itself: a group is shared, so
 * a change to it is a change to every item that uses it, and the merchant
 * confirms those when there is more than one.
 *
 * What a group is for decides its form: versions are always "pick exactly
 * one", add-ons are always optional and come from the add-on library.
 */
interface Props {
  context: MenuContext
  /** "new", the group being edited, or null for closed. */
  group  : LibraryGroup | "new" | null
  onClose: () => void
  onSaved?: (group: LibraryGroup) => void
  /** Reopens it on the latest version, after someone else changed it. */
  onReload?: () => void
}

export function ModifierGroupSheet({ context, group, onClose, onSaved, onReload }: Props) {
  return (
    <Sheet open={group !== null} onOpenChange={(next) => !next && onClose()}>
      <SheetContent className="flex w-full flex-col sm:max-w-xl">
        {group && (
          <GroupEditor
            key={group === "new" ? "new" : `${group.id} ${group.updatedAt}`}
            context={context}
            group={group === "new" ? null : group}
            onClose={onClose}
            onSaved={onSaved}
            onReload={onReload}
          />
        )}
      </SheetContent>
    </Sheet>
  )
}

function moved<T>(list: T[], index: number, delta: number): T[] {
  const next = [...list]
  const target = index + delta
  if (target < 0 || target >= next.length) return list
  ;[next[index], next[target]] = [next[target]!, next[index]!]
  return next
}

function GroupEditor({ context, group, onClose, onSaved, onReload }: Omit<Props, "group"> & { group: LibraryGroup | null }) {
  const { currency, limits } = context
  const id = React.useId()
  const create = useCreateGroup()
  const update = useUpdateGroup()
  const impact = useImpact(currency, context.outlets)
  const [draft, setDraft] = React.useState<DraftGroup>(() => (group ? draftOf(group, currency) : emptyGroup()))
  const [conflict, setConflict] = React.useState(false)
  const [saving, setSaving] = React.useState(false)
  const set = (changes: Partial<DraftGroup>) => setDraft((prev) => ({ ...prev, ...changes }))

  const rule = selectionOf(draft)
  const count = draft.kind === "ADD_ON" ? draft.addOns.length : draft.own.filter((c) => c.name.trim()).length
  // A group of add-ons holds add-ons, any other holds its own choices, so one
  // can't become the other.
  const kinds = (Object.keys(KINDS) as GroupKind[]).filter((k) => !group || (k === "ADD_ON") === (group.kind === "ADD_ON"))

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    // React bubbles a portalled form's submit up the React tree: finishing a
    // group must never submit the item form this sheet was opened from.
    event.stopPropagation()

    const checked = groupPayload(draft, currency)
    if ("problem" in checked) { toast.error(checked.problem); return }
    const body = checked.payload

    setSaving(true)
    try {
      const saved = group
        ? await impact.save(
          () => groupImpact(group.id, { ...body, expectedUpdatedAt: group.updatedAt }),
          (impactKey) => update.mutateAsync({ groupId: group.id, ...body, expectedUpdatedAt: group.updatedAt, impactKey }))
        : await create.mutateAsync(body)
      if (!saved) return
      toast.success(group ? "Group updated" : "Group created")
      onSaved?.(saved)
      onClose()
    } catch (err) {
      if (isConflict(err)) setConflict(true)
      else toast.error(errorText(err, "Couldn't save this group"))
    } finally {
      setSaving(false)
    }
  }

  return (
    <>
      <SheetHeader>
        <SheetTitle>{group ? `Edit “${group.name}”` : "New option group"}</SheetTitle>
        <SheetDescription>Choices a customer makes on an item. Write a group once and use it on any of your items.</SheetDescription>
      </SheetHeader>

      <form onSubmit={submit} className="min-h-0 flex-1 space-y-5 overflow-y-auto px-4 pb-4">
        {conflict && <ConflictNotice onReload={onReload ?? onClose} />}
        {group && <ReviewNote review={group} effect="Items using it stay off the menu" />}
        {group && group.usedBy.length > 0 && (
          <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">
            Used by {group.usedBy.map((i) => i.name).join(", ")}. What you change here changes on {group.usedBy.length === 1 ? "it" : "all of them"}.
          </p>
        )}

        <div className="space-y-1.5">
          <p id={`${id}-kind`} className="text-sm font-medium">What is this group for?</p>
          <Segments
            labelledBy={`${id}-kind`}
            value={draft.kind}
            onChange={(kind) => set({ kind, ...(kind === "VARIANT" ? {} : { minSelect: 0 }) })}
            options={kinds.map((k) => ({ value: k, label: KINDS[k].label }))}
          />
          <p className="text-xs text-muted-foreground">{KINDS[draft.kind].hint}</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-name`} className="text-sm">Group name <span className="text-destructive">*</span></Label>
          <Input
            id={`${id}-name`}
            value={draft.name}
            onChange={(e) => set({ name: e.target.value })}
            placeholder={draft.kind === "VARIANT" ? "Size" : draft.kind === "ADD_ON" ? "Extra toppings" : "Choose a side"}
            maxLength={limits.groupName}
            autoFocus
          />
          <p className="text-xs text-muted-foreground">Customers see this, as you write it, above the choices.</p>
        </div>

        <div className="space-y-1.5">
          <Label htmlFor={`${id}-note`} className="text-sm">Short note</Label>
          <Input
            id={`${id}-note`}
            value={draft.description}
            onChange={(e) => set({ description: e.target.value })}
            placeholder="Optional, e.g. The first side is included"
            maxLength={limits.groupDescription}
          />
        </div>

        {draft.kind !== "VARIANT" && (
          <div className="flex flex-wrap gap-4">
            {draft.kind === "MODIFIER" && (
              <CountField label="At least" value={draft.minSelect} min={0} onChange={(minSelect) => set({ minSelect, maxSelect: Math.max(draft.maxSelect, minSelect) })} />
            )}
            <CountField label="At most" value={draft.maxSelect} min={1} onChange={(maxSelect) => set({ maxSelect, minSelect: Math.min(draft.minSelect, maxSelect) })} />
          </div>
        )}
        <p className="rounded-lg bg-muted/50 px-3 py-2 text-xs text-muted-foreground">{ruleSentence(rule.minSelect, rule.maxSelect)}</p>

        <fieldset className="space-y-2">
          <div className="flex items-baseline justify-between">
            <legend className="text-sm font-medium">{draft.kind === "ADD_ON" ? "Add-ons" : "Choices"} <span className="text-destructive">*</span></legend>
            <span className="text-xs tabular-nums text-muted-foreground">{count}/{limits.choicesPerGroup}</span>
          </div>
          {draft.kind === "ADD_ON"
            ? <AddOnChoices context={context} draft={draft} set={set} />
            : (
              <>
                <ol className="space-y-2">
                  {draft.own.map((choice, index) => (
                    <ChoiceRow
                      key={choice.key}
                      choice={choice}
                      index={index}
                      count={draft.own.length}
                      currency={currency}
                      maxLength={limits.choiceName}
                      onPatch={(changes) => set({ own: draft.own.map((c) => (c.key === choice.key ? { ...c, ...changes } : c)) })}
                      onMove={(delta) => set({ own: moved(draft.own, index, delta) })}
                      onRemove={() => set({ own: draft.own.filter((c) => c.key !== choice.key) })}
                    />
                  ))}
                </ol>
                <Button type="button" variant="outline" size="sm" disabled={draft.own.length >= limits.choicesPerGroup} onClick={() => set({ own: [...draft.own, emptyChoice()] })}>
                  <Plus className="size-4" />Add a choice
                </Button>
              </>
            )}
        </fieldset>

        <div className="flex flex-wrap items-center justify-end gap-2 border-t border-border pt-4">
          <Button type="button" variant="outline" onClick={onClose} disabled={saving}>Cancel</Button>
          <Button type="submit" disabled={saving}>
            {saving && <Loader2 className="size-4 animate-spin" />}
            {group ? "Save group" : "Create group"}
          </Button>
        </div>
      </form>
      {impact.dialog}
    </>
  )
}

function CountField({ label, value, min, onChange }: { label: string; value: number; min: number; onChange: (value: number) => void }) {
  const id = React.useId()
  return (
    <div className="flex items-center gap-2">
      <Label htmlFor={id} className="text-sm">{label}</Label>
      <Input id={id} type="number" min={min} value={value} onChange={(e) => onChange(Math.max(min, Math.trunc(Number(e.target.value)) || 0))} className="w-20" />
    </div>
  )
}

function Mover({ label, index, count, onMove }: { label: string; index: number; count: number; onMove: (delta: number) => void }) {
  const cls = "cursor-pointer rounded p-0.5 text-muted-foreground hover:text-foreground disabled:cursor-not-allowed disabled:opacity-30"
  return (
    <div className="flex flex-col">
      <button type="button" className={cls} disabled={index === 0} onClick={() => onMove(-1)} aria-label={`Move ${label} up`}><ChevronUp className="size-3.5" /></button>
      <button type="button" className={cls} disabled={index === count - 1} onClick={() => onMove(1)} aria-label={`Move ${label} down`}><ChevronDown className="size-3.5" /></button>
    </div>
  )
}

function AddOnChoices({ context, draft, set }: { context: MenuContext; draft: DraftGroup; set: (changes: Partial<DraftGroup>) => void }) {
  const { data: addOns, error } = useAddOns()
  const [creating, setCreating] = React.useState(false)
  const free = (addOns ?? []).filter((a) => !draft.addOns.some((c) => c.addOnId === a.id))
  const { currency } = context

  return (
    <>
      {draft.addOns.length > 0 && (
        <ol className="space-y-2">
          {draft.addOns.map((choice, index) => (
            <li key={choice.addOnId} className="flex flex-wrap items-center gap-2 rounded-lg border border-border p-3">
              <Mover label={choice.name} index={index} count={draft.addOns.length} onMove={(delta) => set({ addOns: moved(draft.addOns, index, delta) })} />
              <div className="min-w-0 flex-1 basis-32">
                <p className="truncate text-sm font-medium text-foreground">{choice.name}</p>
                <p className="text-xs text-muted-foreground">
                  {choice.archived ? "Archived: customers don't see it" : `Its own price is ${formatPrice(choice.priceMinor, currency)}`}
                </p>
              </div>
              <MoneyInput
                size="sm"
                sign="+"
                currency={currency}
                label={`Price of ${choice.name} in this group`}
                value={choice.amount}
                placeholder="own price"
                onChange={(e) => set({ addOns: draft.addOns.map((c) => (c.addOnId === choice.addOnId ? { ...c, amount: e.target.value } : c)) })}
                className="w-36"
              />
              <button
                type="button"
                onClick={() => set({ addOns: draft.addOns.filter((c) => c.addOnId !== choice.addOnId) })}
                className="cursor-pointer rounded p-1.5 text-muted-foreground hover:text-destructive"
                aria-label={`Remove ${choice.name}`}
              >
                <Trash2 className="size-4" />
              </button>
            </li>
          ))}
        </ol>
      )}
      <p className="text-xs text-muted-foreground">Leave a price empty to follow the add-on&apos;s own price.</p>
      {error && <p className="text-xs text-destructive">Couldn&apos;t load your add-ons. Close this and try again.</p>}
      <div className="flex flex-wrap gap-2">
        {free.length > 0 && (
          // Always back to its placeholder: picking adds to the list above.
          <Select value="" onValueChange={(addOnId) => {
            const picked = free.find((a) => a.id === addOnId)
            if (picked) set({ addOns: [...draft.addOns, addOnChoice(picked)] })
          }}>
            <SelectTrigger className="min-w-48 flex-1" aria-label="Add one of your add-ons"><SelectValue placeholder="Add one of your add-ons…" /></SelectTrigger>
            <SelectContent>
              {free.map((a) => <SelectItem key={a.id} value={a.id}>{a.name} · {formatPrice(a.priceMinor, currency)}</SelectItem>)}
            </SelectContent>
          </Select>
        )}
        <Button type="button" variant="outline" size="sm" className="h-9" onClick={() => setCreating(true)}><Plus className="size-4" />New add-on</Button>
      </div>
      <AddOnSheet
        context={context}
        addOn={creating ? "new" : null}
        onClose={() => setCreating(false)}
        onSaved={(addOn) => set({ addOns: [...draft.addOns, addOnChoice(addOn)] })}
      />
    </>
  )
}

function ChoiceRow({ choice, index, count, currency, maxLength, onPatch, onMove, onRemove }: {
  choice   : OwnChoice
  index    : number
  count    : number
  currency : MenuCurrency
  maxLength: number
  onPatch  : (changes: Partial<OwnChoice>) => void
  onMove   : (delta: number) => void
  onRemove : () => void
}) {
  const id = React.useId()
  const delta = joinDelta(choice.kind, choice.amount, currency)
  const label = choice.name.trim() || `Choice ${index + 1}`

  return (
    <li className="space-y-2 rounded-lg border border-border p-3">
      <div className="flex items-end gap-2">
        <Mover label={label} index={index} count={count} onMove={onMove} />
        <div className="min-w-0 flex-1 space-y-1">
          <Label htmlFor={`${id}-name`} className="text-xs text-muted-foreground">
            Choice {index + 1}{!choice.isAvailable && " · sold out"}
          </Label>
          <Input
            id={`${id}-name`}
            value={choice.name}
            onChange={(e) => onPatch({ name: e.target.value })}
            placeholder={index === 0 ? "e.g. Regular" : "e.g. Large"}
            maxLength={maxLength}
          />
        </div>
        <button
          type="button"
          onClick={onRemove}
          disabled={count === 1}
          className="mb-1.5 cursor-pointer rounded p-1.5 text-muted-foreground hover:text-destructive disabled:cursor-not-allowed disabled:opacity-30"
          aria-label={`Remove ${label}`}
        >
          <Trash2 className="size-4" />
        </button>
      </div>

      <div className="flex flex-wrap items-center gap-2 pl-6">
        <span className="text-xs text-muted-foreground" id={`${id}-kind`}>Price change</span>
        <Segments<DeltaKind>
          compact
          labelledBy={`${id}-kind`}
          value={choice.kind}
          onChange={(kind) => onPatch({ kind })}
          options={[
            { value: "none",  label: "No change" },
            { value: "extra", label: "Extra charge" },
            { value: "less",  label: "Discount" },
          ]}
        />
        {choice.kind !== "none" && (
          <MoneyInput
            size="sm"
            currency={currency}
            sign={choice.kind === "extra" ? "+" : "−"}
            label={`${choice.kind === "extra" ? "Extra charge" : "Discount"} for ${label}`}
            value={choice.amount}
            onChange={(e) => onPatch({ amount: e.target.value })}
            aria-invalid={delta === null}
            className="w-36"
          />
        )}
      </div>
      <p className={cn("pl-6 text-xs", delta === null ? "text-destructive" : "text-muted-foreground")}>
        {delta === null ? `Enter the amount it ${choice.kind === "extra" ? "adds" : "takes off"}.` : describeDelta(delta, currency)}
      </p>
    </li>
  )
}
