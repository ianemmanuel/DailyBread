"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { BookOpen, CalendarDays, ImageIcon, ListChecks, Loader2, MapPin, Save } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Skeleton } from "@/components/ui/skeleton"
import { Textarea } from "@/components/ui/textarea"
import { FormField, FormSection } from "@/components/dashboard/form"
import { errorText, isConflict } from "@/lib/menu/errors"
import { releasePreview } from "@/lib/menu/media"
import { formatPrice } from "@/lib/menu/money"
import { ALWAYS, scheduleDraft, scheduleOf, type ScheduleDraft } from "@/lib/menu/schedule"
import { useAllMenuItems, type MenuContext } from "@/lib/queries/menu"
import { useCreateMenu, useUpdateMenu, type MenuPayload, type MerchantMenu } from "@/lib/queries/menus"
import { ConflictNotice } from "../meals/ConflictNotice"
import { LoadFailed } from "../meals/LoadFailed"
import type { MealImageValue } from "../meals/MealImageGallery"
import { MenuImageField } from "./MenuImageField"
import { ScheduleEditor } from "./ScheduleEditor"

/*
 * Create or edit one menu: a named set of the merchant's items, the locations
 * that serve it, and when. It holds no price and no availability: each location
 * keeps its own, so one menu serves several.
 *
 * A new menu is a DRAFT, and may be unfinished. The backend checks everything
 * again; a menu that is published has to stay complete.
 */
export function MenuForm({ context, menu }: { context: MenuContext; menu?: MerchantMenu }) {
  const router = useRouter()
  const { currency, limits } = context
  const create = useCreateMenu()
  const update = useUpdateMenu(menu?.id ?? "")
  const items = useAllMenuItems()

  const [name, setName] = React.useState(menu?.name ?? "")
  const [description, setDescription] = React.useState(menu?.description ?? "")
  const [image, setImage] = React.useState<MealImageValue | null>(menu?.image ? { id: menu.image.id, url: menu.image.url, isLocal: false } : null)
  const [chosen, setChosen] = React.useState(() => new Set(menu?.items.map((i) => i.id)))
  const [schedule, setSchedule] = React.useState(() => scheduleDraft(menu?.schedule ?? ALWAYS))
  /** The outlets serving it: null = on the menu's own schedule. */
  const [places, setPlaces] = React.useState<Record<string, ScheduleDraft | null>>(() => menu
    ? Object.fromEntries(menu.outlets.map((o) => [o.id, o.schedule && scheduleDraft(o.schedule)]))
    : context.outlets.length === 1 ? { [context.outlets[0]!.id]: null } : {})
  const [search, setSearch] = React.useState("")
  const [nameError, setNameError] = React.useState<string>()
  const [conflict, setConflict] = React.useState(false)
  const saving = create.isPending || update.isPending

  const shown = React.useRef(image)
  React.useEffect(() => { shown.current = image }, [image])
  React.useEffect(() => () => { if (shown.current?.isLocal) releasePreview(shown.current.url) }, [])

  // One closed for good stays on a menu that has it, and is offered to no other.
  const outlets = context.outlets.filter((o) => o.status !== "DECOMMISSIONED" || o.id in places)

  function toggle(ids: string[], on: boolean) {
    setChosen((was) => {
      const next = new Set(was)
      for (const id of ids) if (on) next.add(id); else next.delete(id)
      return next
    })
  }

  async function submit(event: React.FormEvent) {
    event.preventDefault()
    if (!name.trim()) { setNameError("Give the menu a name."); toast.error("Check the highlighted fields"); return }
    const own = scheduleOf(schedule)
    if ("problem" in own) { toast.error(own.problem); return }
    const serving: MenuPayload["outlets"] = []
    for (const [outletId, draft] of Object.entries(places)) {
      const there = draft && scheduleOf(draft)
      if (there && "problem" in there) { toast.error(`${outlets.find((o) => o.id === outletId)?.name}: ${there.problem}`); return }
      serving.push({ outletId, schedule: there && there.schedule })
    }
    const body: MenuPayload = {
      name: name.trim(), description: description.trim() || null, image: !image ? null : image.isLocal ? { uploadId: image.id } : { keep: true },
      schedule: own.schedule, itemIds: [...chosen], outlets: serving,
    }
    try {
      if (menu) {
        await update.mutateAsync({ ...body, expectedUpdatedAt: menu.updatedAt })
        setConflict(false)
        toast.success("Menu saved")
        router.refresh()
      } else {
        const made = await create.mutateAsync(body)
        toast.success("Saved as a draft")
        router.push(`/menus/${made.id}`)
      }
    } catch (err) {
      if (isConflict(err)) setConflict(true)
      else toast.error(errorText(err, "Couldn't save the menu"))
    }
  }

  /* Until the list is there, and whatever it leaves out, what the menu holds is
   * kept: only a tick changes it. */
  const all = (items.data ?? []).filter((i) => i.status !== "ARCHIVED" || chosen.has(i.id))
  const matching = all.filter((i) => i.name.toLowerCase().includes(search.trim().toLowerCase()))
  const sections = [...context.sections, { id: null, name: "Not in a section" }]
    .map((s) => ({ ...s, items: matching.filter((i) => (i.section?.id ?? null) === s.id) })).filter((s) => s.items.length > 0)

  return (
    <form onSubmit={submit} className="space-y-4">
      {conflict && <ConflictNotice onReload={() => { setConflict(false); router.refresh() }} />}
      <div className="grid gap-4 lg:grid-cols-2 lg:items-start">
        <FormSection icon={BookOpen} title="The menu" description="What this menu is called, wherever it is served.">
          <FormField label="Name" required counter={`${name.length}/${limits.menuName}`} error={nameError} hint="For example Breakfast, All day or Weekend specials.">
            <Input value={name} maxLength={limits.menuName} placeholder="Breakfast" onChange={(e) => { setName(e.target.value); setNameError(undefined) }} />
          </FormField>
          <FormField label="Description" counter={`${description.length}/${limits.menuDescription}`} hint="What this menu is for, in a line or two.">
            <Textarea value={description} maxLength={limits.menuDescription} className="min-h-20" onChange={(e) => setDescription(e.target.value)} />
          </FormField>
        </FormSection>
        <FormSection icon={ImageIcon} title="Picture" description="Shown wherever this menu is shown.">
          <MenuImageField value={image} onChange={setImage} disabled={saving} />
        </FormSection>
      </div>

      <FormSection icon={CalendarDays} title="When it's served" description="On each location's own clock, and only while the location is open.">
        <ScheduleEditor value={schedule} onChange={setSchedule} name="this menu" disabled={saving} />
      </FormSection>

      <FormSection icon={MapPin} title="Where it's served" description="One menu can serve several locations. One of them can keep times of its own.">
        {outlets.length === 0 && <p className="text-sm text-muted-foreground">You have no location yet. Save the menu now and choose where it&apos;s served later.</p>}
        <ul className="space-y-2">
          {outlets.map((o) => {
            const on = o.id in places
            const draft = places[o.id] ?? null
            return (
              <li key={o.id} className="space-y-3 rounded-xl border border-border p-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <label className="flex min-w-0 flex-1 basis-48 cursor-pointer items-center gap-3">
                    <input type="checkbox" checked={on} disabled={saving} className="size-4 shrink-0 cursor-pointer accent-[var(--primary)]"
                      onChange={() => setPlaces((was) => on ? Object.fromEntries(Object.entries(was).filter(([id]) => id !== o.id)) : { ...was, [o.id]: null })} />
                    <span className="min-w-0">
                      <span className="block truncate text-sm font-medium text-foreground">{o.name}</span>
                      <span className="block truncate text-xs text-muted-foreground">{o.status === "DECOMMISSIONED" ? "Closed for good" : o.address}</span>
                    </span>
                  </label>
                  {on && (
                    <Button type="button" variant="ghost" size="sm" disabled={saving}
                      onClick={() => setPlaces((was) => ({ ...was, [o.id]: draft ? null : structuredClone(schedule) }))}>
                      {draft ? "Use the menu's times" : "Set its own times"}<span className="sr-only"> at {o.name}</span>
                    </Button>
                  )}
                </div>
                {draft && <ScheduleEditor value={draft} onChange={(d) => setPlaces((was) => ({ ...was, [o.id]: d }))} name={o.name} disabled={saving} />}
              </li>
            )
          })}
        </ul>
      </FormSection>

      <FormSection icon={ListChecks} title="Items on this menu" description="Prices, options and what is sold out stay each location's own. A location shows only the items it sells."
        aside={<span className="shrink-0 text-xs tabular-nums text-muted-foreground">{chosen.size} chosen</span>}>
        {items.isLoading ? <Skeleton className="h-32 w-full" />
          : items.isError ? <LoadFailed what="items" onRetry={() => void items.refetch()} />
          : all.length === 0 ? <p className="text-sm text-muted-foreground">You have no items yet. Add them under Meals first.</p>
          : (
            <>
              <Input type="search" aria-label="Find an item" placeholder="Find an item" value={search} onChange={(e) => setSearch(e.target.value)} />
              {sections.length === 0 && <p className="text-sm text-muted-foreground">No item matches that.</p>}
              {sections.map((s) => {
                const ids = s.items.map((i) => i.id)
                const every = ids.every((id) => chosen.has(id))
                return (
                  <fieldset key={s.id ?? "none"} className="space-y-2">
                    <div className="flex items-center justify-between gap-3">
                      <legend className="text-xs font-medium text-muted-foreground">{s.name}</legend>
                      <button type="button" disabled={saving} onClick={() => toggle(ids, !every)} className="cursor-pointer text-xs font-medium text-primary hover:underline">
                        {every ? "Clear" : "Select all"}<span className="sr-only"> in {s.name}</span>
                      </button>
                    </div>
                    <ul className="grid gap-2 sm:grid-cols-2">
                      {s.items.map((i) => (
                        <li key={i.id}>
                          <label className="flex cursor-pointer items-center gap-3 rounded-xl border border-border p-2.5 hover:bg-muted/40 has-[input:checked]:border-primary/50 has-[input:checked]:bg-primary/5">
                            <input type="checkbox" checked={chosen.has(i.id)} disabled={saving} onChange={() => toggle([i.id], !chosen.has(i.id))} className="size-4 shrink-0 cursor-pointer accent-[var(--primary)]" />
                            <span className="min-w-0 flex-1">
                              <span className="block truncate text-sm font-medium text-foreground">{i.name}</span>
                              <span className="block truncate text-xs text-muted-foreground">
                                {formatPrice(i.basePriceMinor, currency)}{i.isCombo && " · combo"}{i.status !== "ACTIVE" && ` · ${i.status === "DRAFT" ? "draft" : "archived"}`}
                              </span>
                            </span>
                          </label>
                        </li>
                      ))}
                    </ul>
                  </fieldset>
                )
              })}
            </>
          )}
      </FormSection>

      <div className="flex flex-wrap items-center justify-between gap-3 rounded-2xl border border-border bg-card px-4 py-3">
        <p className="text-xs text-muted-foreground"><span className="text-destructive">*</span> Required. {menu ? "Saving changes this menu at every location that serves it." : "A draft can be finished later."}</p>
        <div className="flex items-center gap-2">
          <Button type="button" variant="outline" className="rounded-full" disabled={saving} onClick={() => router.push("/menus")}>Cancel</Button>
          <Button type="submit" className="rounded-full" disabled={saving}>
            {saving ? <Loader2 className="size-4 animate-spin" /> : <Save className="size-4" />}{menu ? "Save changes" : "Save as draft"}
          </Button>
        </div>
      </div>
    </form>
  )
}
