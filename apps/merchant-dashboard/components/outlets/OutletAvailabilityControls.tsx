"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { DoorClosed, DoorOpen, Loader2, RotateCcw } from "lucide-react"
import { Button } from "@/components/ui/button"
import {
  DropdownMenu, DropdownMenuContent, DropdownMenuItem, DropdownMenuTrigger,
} from "@/components/ui/dropdown-menu"
import { ClientApiError, clientFetch } from "@/lib/api/client"
import { overridePeriods, periodLabel } from "@/lib/outlets/trading"
import type { OutletAvailability, SetOutletAvailabilityRequest } from "@repo/types/merchant-app"

/*
 * Open or close the outlet by hand. Without a period, the backend ends it at
 * the next scheduled opening or close, so a forgotten switch rights itself; a
 * period is offered only up to the longest the platform allows.
 */
export function OutletAvailabilityControls({ outletId, availability }: { outletId: string; availability: OutletAvailability }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState(false)

  async function choose(mode: SetOutletAvailabilityRequest["mode"], minutes?: number) {
    setBusy(true)
    try {
      const until = minutes ? new Date(Date.now() + minutes * 60_000).toISOString() : undefined
      await clientFetch<OutletAvailability>(`/api/outlets/${outletId}/availability`, {
        method: "PUT",
        body  : JSON.stringify({ mode, ...(until ? { until } : {}) }),
      })
      toast.success(mode === "AUTO" ? "Following your opening hours" : mode === "FORCE_OPEN" ? "Outlet opened" : "Outlet closed")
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

  const mode    = availability.open ? "FORCE_CLOSED" : "FORCE_OPEN"
  const label   = availability.open ? "Close now" : "Open now"
  const Icon    = availability.open ? DoorClosed : DoorOpen
  const periods = overridePeriods(availability)
  const icon    = busy ? <Loader2 className="size-3.5 animate-spin" /> : <Icon className="size-3.5" />

  if (periods.length === 0) {
    return (
      <Button type="button" size="sm" variant="outline" disabled={busy} onClick={() => choose(mode)}>
        {icon} {label}
      </Button>
    )
  }
  return (
    <DropdownMenu>
      <DropdownMenuTrigger asChild>
        <Button type="button" size="sm" variant="outline" disabled={busy}>{icon} {label}</Button>
      </DropdownMenuTrigger>
      <DropdownMenuContent align="end">
        <DropdownMenuItem onSelect={() => choose(mode)}>
          {availability.open ? "Until it next opens" : "Until it next closes"}
        </DropdownMenuItem>
        {periods.map((m) => (
          <DropdownMenuItem key={m} onSelect={() => choose(mode, m)}>For {periodLabel(m)}</DropdownMenuItem>
        ))}
      </DropdownMenuContent>
    </DropdownMenu>
  )
}
