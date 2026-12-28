"use client"

import * as React from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { localNow, zoneLabel } from "@/lib/menu/clock"
import { errorText } from "@/lib/menu/errors"
import { useSetAvailabilityAt } from "@/lib/queries/menu"
import { outletTime } from "@/lib/outlets/trading"
import { AvailabilityToggle } from "./Segments"

/*
 * Something sold out at ONE outlet: an item, a choice or an add-on.
 *
 * A service action, not a menu edit: whoever works there does it mid-shift, so
 * one tap saves it. When it is back is a second, optional step, on the outlet's
 * clock; then it returns by itself.
 */
export function SoldOutControl({ outlet, what, id, name, isAvailable, soldOutUntil, locked }: {
  outlet      : { id: string; timezone: string | null }
  what        : "offerings" | "modifier-options" | "add-ons"
  id          : string
  name        : string
  isAvailable : boolean
  soldOutUntil: string | null
  /** Switched off for every outlet, or not this member's to change. */
  locked     ?: boolean
}) {
  const router = useRouter()
  const write = useSetAvailabilityAt()
  // Optimistic: the tap shows at once, until the page holds the answer or it fails.
  const [tapped, setTapped] = React.useState<boolean | null>(null)
  const [at, setAt] = React.useState<string | null>(null)
  React.useEffect(() => setTapped(null), [isAvailable, soldOutUntil])

  const available = tapped ?? isAvailable
  const zone = outlet.timezone

  async function save(next: boolean, until?: string) {
    setTapped(next)
    try {
      await write.mutateAsync({ outletId: outlet.id, what, id, isAvailable: next, ...(until ? { until } : {}) })
      toast.success(next ? `${name} is available again` : until ? `${name} is sold out until then` : `${name} is sold out`)
      setAt(null)
      router.refresh()
    } catch (err) {
      setTapped(null)
      toast.error(errorText(err, "Couldn't change availability"))
    }
  }

  return (
    <div className="flex flex-col items-end gap-1">
      <AvailabilityToggle name={name} isAvailable={available} disabled={locked || write.isPending} onChange={(next) => save(next)} />
      {!available && !locked && at === null && (
        <span className="flex flex-wrap items-center justify-end gap-x-1.5 text-xs text-muted-foreground">
          {soldOutUntil && zone ? `Back ${outletTime(soldOutUntil, zone)}` : "Until you turn it back on"}
          {zone && (
            <button type="button" disabled={write.isPending} onClick={() => setAt("")} className="cursor-pointer font-medium text-primary hover:underline">
              {soldOutUntil ? "Change" : "Set a time"}<span className="sr-only"> {name} is back</span>
            </button>
          )}
        </span>
      )}
      {!available && !locked && at !== null && zone && (
        <span className="flex flex-wrap items-center justify-end gap-1.5">
          <Input
            type="datetime-local"
            aria-label={`When ${name} is back, ${zoneLabel(zone)}`}
            title={zoneLabel(zone)}
            value={at}
            min={localNow(zone, 1)}
            onChange={(e) => setAt(e.target.value)}
            className="h-8 w-52 text-xs"
          />
          <Button type="button" size="sm" disabled={!at || write.isPending} onClick={() => save(false, at)}>
            {write.isPending && <Loader2 className="size-3.5 animate-spin" />}Save
          </Button>
          {soldOutUntil && <Button type="button" size="sm" variant="ghost" disabled={write.isPending} onClick={() => save(false)}>No set time</Button>}
          <Button type="button" size="sm" variant="ghost" onClick={() => setAt(null)}>Cancel</Button>
        </span>
      )}
    </div>
  )
}
