"use client"

import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { CalendarClock } from "lucide-react"
import { Button } from "@/components/ui/button"
import { describeChange } from "@/lib/menu/clock"
import { errorText } from "@/lib/menu/errors"
import type { MenuCurrency } from "@/lib/menu/money"
import type { PendingChange } from "@/lib/queries/menu"
import { useCancelScheduled } from "@/lib/queries/menus"

/*
 * A scheduled change that is still to come, shown where the same value is
 * edited: it happens after a save made now, and undoes it.
 */
export function PendingNotice({ change, currency }: { change: PendingChange | null; currency: MenuCurrency }) {
  if (!change) return null
  return (
    <p role="note" className="flex items-start gap-2 rounded-xl border border-info/30 bg-info/5 px-3 py-2 text-xs text-foreground">
      <CalendarClock className="mt-0.5 size-3.5 shrink-0 text-muted-foreground" />
      <span>{describeChange(change, currency)}. It still happens after anything you save now, unless you cancel it.</span>
    </p>
  )
}

export function CancelChangeButton({ changeId, label = "Cancel it" }: { changeId: string; label?: string }) {
  const router = useRouter()
  const cancel = useCancelScheduled()
  async function run() {
    try {
      await cancel.mutateAsync(changeId)
      toast.success("Cancelled. Nothing will change.")
    } catch (err) {
      toast.error(errorText(err, "Couldn't cancel it"))
    }
    // After a refusal too: it may just have happened.
    router.refresh()
  }
  return <Button type="button" variant="ghost" size="sm" disabled={cancel.isPending} onClick={run}>{label}</Button>
}
