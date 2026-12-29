"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarClock, Check, CircleOff, Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { FormSection } from "@/components/dashboard/form"
import { describeChange, zonesOf } from "@/lib/menu/clock"
import { errorText } from "@/lib/menu/errors"
import { MENU_STATUS } from "@/lib/menu/schedule"
import type { MenuContext } from "@/lib/queries/menu"
import { menuStatusImpact, useScheduleChange, useSetMenuStatus, type MenuStatusImpact, type MerchantMenu } from "@/lib/queries/menus"
import { outletTime } from "@/lib/outlets/trading"
import { CancelChangeButton } from "../meals/PendingNotice"
import { needsAnswer, StatusImpactDialog } from "./StatusImpactDialog"
import { WhenFields, whenBody, whenChosen, type When } from "../meals/WhenFields"

/** Publish or retire a menu, now or later, and what its schedule says now. */
export function MenuStatusCard({ menu, context }: { menu: MerchantMenu; context: MenuContext }) {
  const router = useRouter()
  const setStatus = useSetMenuStatus(menu.id)
  const schedule = useScheduleChange()
  const [when, setWhen] = React.useState<When | null>(null)
  const [asking, setAsking] = React.useState(false)
  const [shown, setShown] = React.useState<{ outlets: MenuStatusImpact[]; later: boolean; answer: (go: boolean) => void } | null>(null)
  const busy = asking || setStatus.isPending || schedule.isPending
  const retire = menu.status === "PUBLISHED"
  const zones = zonesOf(context.outlets)

  /** Says what customers would stop seeing first, when there is any. */
  async function run(write: () => Promise<unknown>, done: string, later = false) {
    try {
      setAsking(true)
      const outlets = await menuStatusImpact(menu.id, retire ? "RETIRED" : "PUBLISHED").finally(() => setAsking(false))
      if (needsAnswer(outlets)) {
        const go = await new Promise<boolean>((answer) => setShown({ outlets, later, answer }))
        setShown(null)
        if (!go) return
      }
      await write()
      toast.success(done)
      setWhen(null)
    } catch (err) {
      toast.error(errorText(err, "Something went wrong"))
    }
    // After a refusal too: it may already be what someone else made it.
    router.refresh()
  }
  const now = () => run(
    () => setStatus.mutateAsync({ status: retire ? "RETIRED" : "PUBLISHED", expectedUpdatedAt: menu.updatedAt, acknowledgedChanges: menu.pendingChange ? [menu.pendingChange.id] : [] }),
    retire ? "Menu retired" : "Menu published")
  const later = () => run(
    () => schedule.mutateAsync({ kind: retire ? "MENU_RETIRE" : "MENU_PUBLISH", menuId: menu.id, ...whenBody(zones, when!) }), "Scheduled", true)

  const verb = retire ? "Retire" : "Publish"
  return (
    <FormSection icon={retire ? Check : CircleOff} title={MENU_STATUS[menu.status].label} description={MENU_STATUS[menu.status].description}>
      {shown && <StatusImpactDialog retire={retire} {...shown} onAnswer={shown.answer} />}
      {menu.status === "PUBLISHED" && (
        <ul className="space-y-1 text-sm text-foreground">
          {menu.outlets.map((o) => (
            <li key={o.id}>
              <span className="font-medium">{o.name}:</span>{" "}
              {!o.serving || !o.timezone ? "its local time isn't set up yet, so it isn't served there"
                : o.serving.now ? `on now${o.serving.until ? ` until ${outletTime(o.serving.until, o.timezone)}` : ""}`
                : o.serving.nextAt ? `next ${outletTime(o.serving.nextAt, o.timezone)}` : "no time is coming up"}
            </li>
          ))}
        </ul>
      )}
      {menu.pendingChange && (
        <div role="note" className="flex flex-wrap items-center justify-between gap-2 rounded-xl border border-info/30 bg-info/5 px-3 py-2 text-sm">
          <span className="min-w-0 flex-1 basis-60">{describeChange(menu.pendingChange, context.currency)}. It still happens after anything you do now, unless you cancel it.</span>
          <CancelChangeButton changeId={menu.pendingChange.id} />
        </div>
      )}
      <div className="flex flex-wrap gap-2">
        <Button type="button" variant={retire ? "outline" : "success"} className="rounded-full" onClick={now} disabled={busy}>
          {(asking || setStatus.isPending) && <Loader2 className="size-4 animate-spin" />}{verb} now
        </Button>
        {!menu.pendingChange && zones.length > 0 && when === null && (
          <Button type="button" variant="ghost" className="rounded-full" onClick={() => setWhen({ at: "", timezone: "" })} disabled={busy}><CalendarClock className="size-4" />{verb} later</Button>
        )}
      </div>
      {when && (
        <div className="space-y-4 rounded-xl border border-border p-4">
          <WhenFields zones={zones} value={when} onChange={setWhen} disabled={busy} />
          <div className="flex gap-2">
            <Button type="button" size="sm" onClick={later} disabled={busy || !whenChosen(zones, when)}>{schedule.isPending && <Loader2 className="size-4 animate-spin" />}Schedule it</Button>
            <Button type="button" size="sm" variant="ghost" onClick={() => setWhen(null)} disabled={busy}>Cancel</Button>
          </div>
        </div>
      )}
    </FormSection>
  )
}
