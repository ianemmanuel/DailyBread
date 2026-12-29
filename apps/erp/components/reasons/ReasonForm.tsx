"use client"

import { useEffect, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Plus, Pencil, Globe2, MapPin } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Checkbox } from "@/components/ui/checkbox"
import { Switch } from "@/components/ui/switch"
import {
  Sheet, SheetContent, SheetHeader, SheetTitle, SheetDescription, SheetFooter,
} from "@/components/ui/sheet"
import { ReasonActions, REASON_ACTION_LABEL, type ReasonAction } from "@repo/types/enums"
import type { ReasonRow } from "@/types"

/*
 * Create or edit ONE Action Reason. Writes go to the one reason system
 * (/admin/v1/action-reasons); the backend checks the permission and the REACH
 * (platform-wide needs a global admin, a country reason that country's admin).
 *
 * The CODE is the system's: generated from the first name and never edited,
 * so it is not a field here. A country VERSION reuses the platform reason's
 * code — that shared code is what makes it replace the platform one there.
 * An edit carries the version it was made on: a reason someone else changed
 * meanwhile is refused, never overwritten.
 */

type Props = (
  /** A new reason: platform-wide (countryId null) or a country's own. */
  | { mode: "create"; countryId: string | null; reachLabel: string }
  /** A country VERSION of a platform reason: replaces it in that country only. */
  | { mode: "override"; base: ReasonRow; countryId: string; countryName: string }
  | { mode: "edit"; reason: ReasonRow }
) & {
  /** The actions this admin may write reasons for — from the server
   *  (authorableActions). Only these are offered; the backend refuses the rest. */
  authorableActions: readonly ReasonAction[]
  /** Controlled from outside (e.g. a row's menu); otherwise renders its own trigger. */
  open?        : boolean
  onOpenChange?: (open: boolean) => void
}

const ACTION_GROUPS: { title: string; hint: string; actions: { key: ReasonAction; hint: string }[] }[] = [
  {
    title  : "One listing",
    hint   : "One item at one outlet",
    actions: [
      { key: ReasonActions.LISTING_HIDE,    hint: "Quietly take it off the marketplace" },
      { key: ReasonActions.LISTING_SUSPEND, hint: "Pause it at that outlet; the merchant is told" },
    ],
  },
  {
    title  : "The whole item",
    hint   : "Every outlet that sells it — country and global admins",
    actions: [
      { key: ReasonActions.DISH_SEND_BACK,  hint: "Ask the merchant to revise the dish" },
      { key: ReasonActions.GROUP_SEND_BACK, hint: "Ask the merchant to revise one option group" },
      { key: ReasonActions.DISH_SUSPEND,    hint: "Pause the dish everywhere" },
      { key: ReasonActions.DISH_BAN,        hint: "Remove the dish; the merchant cannot edit it" },
    ],
  },
  {
    title  : "Applications",
    hint   : "Merchants' and outlets'; the reviewer may write their own words instead",
    actions: [
      { key: ReasonActions.MERCHANT_REJECT,         hint: "Close a merchant's application" },
      { key: ReasonActions.MERCHANT_NEEDS_REVISION, hint: "Ask the applicant to change it" },
      { key: ReasonActions.OUTLET_REJECT,           hint: "Close an outlet's application" },
      { key: ReasonActions.OUTLET_NEEDS_REVISION,   hint: "Ask the merchant to change it" },
    ],
  },
]

export function ReasonForm(props: Props) {
  const router  = useRouter()
  const editing = props.mode === "edit" ? props.reason : null
  const base    = props.mode === "override" ? props.base : null
  const seed    = editing ?? base

  const controlled = props.open !== undefined
  const [ownOpen, setOwnOpen] = useState(false)
  const open    = controlled ? props.open! : ownOpen
  const setOpen = (o: boolean) => (controlled ? props.onOpenChange?.(o) : setOwnOpen(o))

  const [pending, setPending] = useState(false)
  const [label, setLabel]     = useState("")
  const [message, setMessage] = useState("")
  const [actions, setActions] = useState<ReasonAction[]>([])
  const [active, setActive]   = useState(true)
  const [version, setVersion] = useState("")

  // Reset to the record each time the sheet opens, so a cancelled edit never
  // leaks into the next one.
  useEffect(() => {
    if (!open) return
    setLabel(seed?.label ?? ""); setMessage(seed?.merchantMessage ?? "")
    setActions(seed?.appliesTo ?? []); setActive(editing?.isActive ?? true)
    setVersion(editing?.updatedAt ?? "")
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open])

  const countryId = props.mode === "create" || props.mode === "override" ? props.countryId : editing?.countryId ?? null
  const toggle = (a: ReasonAction, on: boolean) =>
    setActions((cur) => (on ? [...new Set([...cur, a])] : cur.filter((x) => x !== a)))
  const ready = label.trim() && message.trim() && actions.length > 0

  const reach = editing
    ? editing.countryName
      ? { icon: MapPin, text: editing.replacesPlatformId ? `${editing.countryName} version of a platform reason` : `${editing.countryName} only` }
      : { icon: Globe2, text: "Platform-wide — every country without its own version" }
    : props.mode === "override"
      ? { icon: MapPin, text: `${props.countryName} version — replaces “${props.base.label}” in ${props.countryName} only` }
      : props.mode === "create"
        ? { icon: countryId ? MapPin : Globe2, text: props.reachLabel }
        : null

  async function save() {
    setPending(true)
    const res = editing
      ? await fetch(`/api/action-reasons/${editing.id}`, {
          method : "PATCH",
          headers: { "Content-Type": "application/json" },
          body   : JSON.stringify({
            label: label.trim(), description: message.trim(), isActive: active,
            appliesTo: actions, expectedUpdatedAt: version,
          }),
        })
      : await fetch("/api/action-reasons", {
          method : "POST",
          headers: { "Content-Type": "application/json" },
          body   : JSON.stringify({
            label: label.trim(), description: message.trim(), appliesTo: actions,
            ...(countryId ? { countryId } : {}),
            // Only a country version names a code: the one it replaces.
            ...(base ? { code: base.code } : {}),
          }),
        })
    const data = await res.json().catch(() => ({}))
    if (res.ok) {
      toast.success(editing ? "Action reason updated" : "Action reason added")
      setOpen(false)
      router.refresh()
    } else toast.error(data.message ?? "Something went wrong")
    setPending(false)
  }

  const title = editing
    ? "Edit action reason"
    : props.mode === "override" ? `Add ${props.countryName} version`
    : countryId ? "Add country action reason" : "Create platform action reason"

  return (
    <>
      {!controlled && (
        editing ? (
          <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => setOpen(true)}>
            <Pencil className="h-3.5 w-3.5" /> Edit
          </Button>
        ) : props.mode === "override" ? (
          <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => setOpen(true)}>
            <Plus className="h-3.5 w-3.5" /> Add {props.countryName} version
          </Button>
        ) : (
          <Button type="button" className="gap-1.5 rounded-full" onClick={() => setOpen(true)}>
            <Plus className="h-4 w-4" /> {countryId ? "Add country reason" : "Create platform reason"}
          </Button>
        )
      )}

      <Sheet open={open} onOpenChange={(o) => !pending && setOpen(o)}>
        <SheetContent className="flex w-full flex-col gap-0 p-0 sm:max-w-lg">
          <SheetHeader className="border-b border-border/70 px-6 py-5">
            <SheetTitle>{title}</SheetTitle>
            <SheetDescription>
              {editing
                ? "Changes apply to future actions only. Every past action keeps the wording it was taken with."
                : "Admins choose it when taking an action; the merchant reads its explanation."}
            </SheetDescription>
            {reach && (
              <p className="mt-2 inline-flex w-fit items-center gap-1.5 rounded-full border border-border/70 bg-muted/40 px-2.5 py-1 text-xs text-foreground">
                <reach.icon className="h-3.5 w-3.5 text-muted-foreground" />
                {reach.text}
              </p>
            )}
          </SheetHeader>

          <div className="flex-1 space-y-6 overflow-y-auto px-6 py-5">
            <div className="space-y-1.5">
              <Label htmlFor="reason-name">Name</Label>
              <Input id="reason-name" value={label} onChange={(e) => setLabel(e.target.value)}
                placeholder="Incorrect allergen information" />
              <p className="text-xs text-muted-foreground">What admins see in the reason picker.</p>
            </div>

            <div className="space-y-1.5">
              <Label htmlFor="reason-message">Explanation for the merchant</Label>
              <Textarea id="reason-message" value={message} onChange={(e) => setMessage(e.target.value)}
                className="min-h-28 text-sm"
                placeholder="What is wrong, in plain words, and what would make it acceptable." />
              <p className="text-xs text-muted-foreground">Used as written. Only a reviewer of an application may write their own words instead.</p>
            </div>

            <fieldset className="space-y-3">
              <legend className="text-sm font-medium text-foreground">Can justify</legend>
              {ACTION_GROUPS
                .map((g) => ({ ...g, actions: g.actions.filter((a) => props.authorableActions.includes(a.key)) }))
                .filter((g) => g.actions.length > 0)
                .map((g) => (
                <div key={g.title} className="space-y-1.5">
                  <p className="text-xs text-muted-foreground">
                    <span className="font-medium text-foreground">{g.title}</span> · {g.hint}
                  </p>
                  <div className="divide-y divide-border/60 overflow-hidden rounded-xl border border-border/70">
                    {g.actions.map(({ key, hint }) => {
                      const checked = actions.includes(key)
                      return (
                        <label
                          key={key}
                          className={`flex cursor-pointer items-start gap-3 px-3 py-2.5 transition-colors ${checked ? "bg-primary/5" : "hover:bg-muted/40"}`}
                        >
                          <Checkbox className="mt-0.5" checked={checked} onCheckedChange={(v) => toggle(key, v === true)} />
                          <span className="min-w-0">
                            <span className="block text-sm font-medium text-foreground">{REASON_ACTION_LABEL[key]}</span>
                            <span className="block text-xs text-muted-foreground">{hint}</span>
                          </span>
                        </label>
                      )
                    })}
                  </div>
                </div>
              ))}
            </fieldset>

            {editing && (
              <label className="flex cursor-pointer items-center justify-between gap-3 rounded-xl border border-border/70 px-3 py-2.5">
                <span>
                  <span className="block text-sm font-medium text-foreground">Active</span>
                  <span className="block text-xs text-muted-foreground">Inactive reasons are not offered to admins.</span>
                </span>
                <Switch checked={active} onCheckedChange={setActive} />
              </label>
            )}
            {editing && editing.otherUses.length > 0 && (
              <p className="text-xs text-muted-foreground">
                This reason was also written for actions that take free text today; those uses are kept.
              </p>
            )}
          </div>

          <SheetFooter className="flex-row justify-end gap-2 border-t border-border/70 px-6 py-4">
            <Button type="button" variant="outline" className="rounded-full" onClick={() => setOpen(false)} disabled={pending}>Cancel</Button>
            <Button type="button" className="gap-1.5 rounded-full" onClick={save} disabled={pending || !ready}>
              {pending && <Loader2 className="h-4 w-4 animate-spin" />}
              {editing ? "Save changes" : "Add reason"}
            </Button>
          </SheetFooter>
        </SheetContent>
      </Sheet>
    </>
  )
}
