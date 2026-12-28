"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { DoorClosed, DoorOpen, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormField } from "@/components/dashboard/form"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { overridePeriods, periodLabel } from "@/lib/outlets/trading"
import type { OutletAvailability, SetOutletAvailabilityRequest } from "@repo/types/merchant-app"

const MAX_REASON = 200
const SCHEDULE = "schedule"

/*
 * Open or close the outlet by hand. Without a period, the backend ends it at
 * the next scheduled opening or close, so a forgotten switch rights itself; a
 * period is offered only up to the longest the platform allows. Closing it asks
 * why: the merchant's team and DailyBread see the reason, customers do not.
 */
export function OutletAvailabilityControls({ outletId, availability }: { outletId: string; availability: OutletAvailability }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)
  const [closing, setClosing] = React.useState(false)
  const [reason, setReason] = React.useState("")
  const [period, setPeriod] = React.useState(SCHEDULE)

  async function choose(mode: SetOutletAvailabilityRequest["mode"], minutes?: number, why?: string) {
    setBusy(true)
    try {
      const until = minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : undefined
      const body: SetOutletAvailabilityRequest = { mode, ...(until ? { until } : {}), ...(why ? { reason: why } : {}) }
      await clientFetch<OutletAvailability>(`/api/outlets/${outletId}/availability`, { method: "PUT", body: JSON.stringify(body) })
      toast.success(mode === "AUTO" ? "Following your opening hours" : mode === "FORCE_OPEN" ? "Outlet opened" : "Outlet closed")
      setClosing(false)
      router.refresh()
    } catch (err) {
      toast.error(err instanceof ClientApiError ? err.message : "That didn't work. Please try again.")
    } finally {
      setBusy(false)
    }
  }

  // Undoing a choice always means going back to the hours, never the opposite choice.
  if (availability.mode !== "AUTO") {
    return (
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => choose("AUTO")}>
        {busy ? <Loader2 className="size-3.5 animate-spin" /> : <RotateCcw className="size-3.5" />} Follow opening hours
      </Button>
    )
  }

  const periods = overridePeriods(availability)

  if (availability.open) {
    return (
      <>
        <Button type="button" size="sm" variant="outline" onClick={() => { setReason(""); setPeriod(SCHEDULE); setClosing(true) }}>
          <DoorClosed className="size-3.5" /> Close now
        </Button>
        <Dialog open={closing} onOpenChange={(next) => !busy && setClosing(next)}>
          <DialogContent>
            <form className="grid gap-4" onSubmit={(e) => { e.preventDefault(); void choose("FORCE_CLOSED", period === SCHEDULE ? undefined : Number(period), reason.trim()) }}>
              <DialogHeader>
                <DialogTitle>Close this outlet</DialogTitle>
                <DialogDescription>Customers can&apos;t order here until it opens again.</DialogDescription>
              </DialogHeader>
              <FormField label="Why" required counter={`${reason.length}/${MAX_REASON}`} hint="Your team and DailyBread see this. Customers don't.">
                <Input value={reason} maxLength={MAX_REASON} aria-label="Why it is closed" placeholder="Power cut" autoFocus onChange={(e) => setReason(e.target.value)} />
              </FormField>
              {periods.length > 0 && (
                <FormField label="For how long">
                  <Select value={period} onValueChange={setPeriod}>
                    <SelectTrigger className="w-full" aria-label="For how long"><SelectValue /></SelectTrigger>
                    <SelectContent>
                      <SelectItem value={SCHEDULE}>Until it next opens</SelectItem>
                      {periods.map((m) => <SelectItem key={m} value={String(m)}>For {periodLabel(m)}</SelectItem>)}
                    </SelectContent>
                  </Select>
                </FormField>
              )}
              <DialogFooter>
                <Button type="button" variant="outline" disabled={busy} onClick={() => setClosing(false)}>Cancel</Button>
                <Button type="submit" disabled={busy || !reason.trim()}>{busy && <Loader2 className="size-3.5 animate-spin" />}Close outlet</Button>
              </DialogFooter>
            </form>
          </DialogContent>
        </Dialog>
      </>
    )
  }

  const icon = busy ? <Loader2 className="size-3.5 animate-spin" /> : <DoorOpen className="size-3.5" />
  if (periods.length === 0) {
    return <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => choose("FORCE_OPEN")}>{icon} Open now</Button>
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" disabled={busy}>{icon} Open now</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => choose("FORCE_OPEN")}>Until it next closes</DropdownMenuItem>
        {periods.map((m) => <DropdownMenuItem key={m} onSelect={() => choose("FORCE_OPEN", m)}>For {periodLabel(m)}</DropdownMenuItem>)}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
