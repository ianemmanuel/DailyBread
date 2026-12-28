"use client"

import * as React from "react"
import { Input } from "@/components/ui/input"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { FormField } from "@/components/dashboard/form"
import { localNow, zoneLabel } from "@/lib/menu/clock"

export interface When { at: string; timezone: string }

/*
 * When a change happens: one moment, on one clock. A change at one outlet is on
 * that outlet's. One for every outlet is still a single moment, so where the
 * outlets keep different clocks the merchant says which one the time is on.
 */
export function WhenFields({ zones, value, onChange, disabled }: {
  zones   : string[]
  value   : When
  onChange: (value: When) => void
  disabled: boolean
}) {
  const zone = zones.length === 1 ? zones[0]! : value.timezone
  return (
    <div className="grid gap-4 sm:grid-cols-2">
      <FormField label="When" required hint={zones.length === 1 ? zoneLabel(zone) : undefined}>
        <Input
          type="datetime-local"
          aria-label="When it happens"
          value={value.at}
          min={zone ? localNow(zone, 1) : undefined}
          onChange={(e) => onChange({ ...value, at: e.target.value })}
          disabled={disabled}
        />
      </FormField>
      {zones.length > 1 && (
        <FormField label="On which clock" required hint="Your locations keep different times. The change happens everywhere at this one moment.">
          <Select value={value.timezone} onValueChange={(timezone) => onChange({ ...value, timezone })} disabled={disabled}>
            <SelectTrigger className="w-full" aria-label="On which clock"><SelectValue placeholder="Choose a clock" /></SelectTrigger>
            <SelectContent>{zones.map((z) => <SelectItem key={z} value={z}>{zoneLabel(z)}</SelectItem>)}</SelectContent>
          </Select>
        </FormField>
      )}
    </div>
  )
}

/** Whether a moment was chosen: a time, and a clock where there is a choice. */
export const whenChosen = (zones: string[], w: When) => !!w.at && (zones.length < 2 || !!w.timezone)
export const whenBody = (zones: string[], w: When) => ({ at: w.at, ...(zones.length > 1 ? { timezone: w.timezone } : {}) })
