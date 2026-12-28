"use client"

import * as React from "react"
import { Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { DAY, DAYS, newDate, newHours, newWindow, type ScheduleDraft } from "@/lib/menu/schedule"
import type { MenuHours } from "@/lib/queries/menus"
import { cn } from "@/lib/utils"
import { Segments } from "../meals/Segments"

/*
 * When a menu is served: always, or on some days at some hours, and the dates
 * that differ. Every time is on the clock of the outlet serving it.
 */
export function ScheduleEditor({ value, onChange, name, disabled }: {
  value   : ScheduleDraft
  onChange: (value: ScheduleDraft) => void
  /** Whose schedule this is, for the fields' names. */
  name    : string
  disabled: boolean
}) {
  const replace = <T extends { key: string }>(list: T[], key: string, change: Partial<T>) => list.map((x) => (x.key === key ? { ...x, ...change } : x))

  return (
    <div className="space-y-4">
      <Segments
        label={`When ${name} is served`}
        value={value.alwaysOn ? "always" : "hours"}
        disabled={disabled}
        onChange={(v) => onChange({ ...value, alwaysOn: v === "always", windows: v === "hours" && value.windows.length === 0 ? [newWindow()] : value.windows })}
        options={[{ value: "always", label: "Whenever the location is open" }, { value: "hours", label: "At set times" }]}
      />

      {!value.alwaysOn && (
        <div className="space-y-2">
          {value.windows.map((w, index) => (
            <div key={w.key} className="flex flex-wrap items-center gap-2 rounded-xl border border-border p-3">
              <div role="group" aria-label={`Days of hours ${index + 1}, ${name}`} className="flex flex-wrap gap-1">
                {DAYS.map((d) => {
                  const on = w.days.includes(d)
                  return (
                    <button key={d} type="button" aria-pressed={on} disabled={disabled}
                      onClick={() => onChange({ ...value, windows: replace(value.windows, w.key, { days: DAYS.filter((x) => (x === d ? !on : w.days.includes(x))) }) })}
                      className={cn("cursor-pointer rounded-md border px-2 py-1 text-xs font-medium", on ? "border-primary bg-primary text-primary-foreground" : "border-border text-muted-foreground hover:bg-muted")}>
                      {DAY[d]}
                    </button>
                  )
                })}
              </div>
              <Hours value={w} name={`hours ${index + 1}, ${name}`} disabled={disabled} onChange={(h) => onChange({ ...value, windows: replace(value.windows, w.key, h) })} />
              <Remove label={`Remove hours ${index + 1}, ${name}`} disabled={disabled} onClick={() => onChange({ ...value, windows: value.windows.filter((x) => x.key !== w.key) })} />
            </div>
          ))}
          <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange({ ...value, windows: [...value.windows, newWindow()] })}><Plus className="size-4" />Add hours</Button>
        </div>
      )}

      <div className="space-y-2">
        <p className="text-sm font-medium text-foreground">Special dates</p>
        <p className="text-xs text-muted-foreground">A date here replaces that day&apos;s usual hours, like a holiday. Leave it without hours and the menu isn&apos;t served that day.</p>
        {value.dates.map((d, index) => {
          const label = `special date ${index + 1}, ${name}`
          const set = (hours: typeof d.hours) => onChange({ ...value, dates: replace(value.dates, d.key, { hours }) })
          return (
            <div key={d.key} className="space-y-2 rounded-xl border border-border p-3">
              <div className="flex flex-wrap items-center gap-2">
                <Input type="date" aria-label={`Day of ${label}`} value={d.date} disabled={disabled} className="w-44"
                  onChange={(e) => onChange({ ...value, dates: replace(value.dates, d.key, { date: e.target.value }) })} />
                <span className="flex-1 text-xs text-muted-foreground">{d.hours.length === 0 && "Not served"}</span>
                <Button type="button" variant="ghost" size="sm" disabled={disabled} onClick={() => set([...d.hours, newHours()])}><Plus className="size-4" />Hours</Button>
                <Remove label={`Remove ${label}`} disabled={disabled} onClick={() => onChange({ ...value, dates: value.dates.filter((x) => x.key !== d.key) })} />
              </div>
              {d.hours.map((h, i) => (
                <div key={h.key} className="flex flex-wrap items-center gap-2">
                  <Hours value={h} name={`hours ${i + 1} of ${label}`} disabled={disabled} onChange={(x) => set(replace(d.hours, h.key, x))} />
                  <Remove label={`Remove hours ${i + 1} of ${label}`} disabled={disabled} onClick={() => set(d.hours.filter((x) => x.key !== h.key))} />
                </div>
              ))}
            </div>
          )
        })}
        <Button type="button" variant="outline" size="sm" disabled={disabled} onClick={() => onChange({ ...value, dates: [...value.dates, newDate()] })}><Plus className="size-4" />Add a date</Button>
      </div>
    </div>
  )
}

function Hours({ value, onChange, name, disabled }: { value: MenuHours; onChange: (v: MenuHours) => void; name: string; disabled: boolean }) {
  const { openTime, closeTime } = value
  const allDay = openTime === "00:00" && closeTime === "00:00"
  return (
    <span className="flex flex-wrap items-center gap-1.5 text-sm text-muted-foreground">
      <Input type="time" aria-label={`Start of ${name}`} value={openTime} disabled={disabled} className="w-28" onChange={(e) => onChange({ openTime: e.target.value, closeTime })} />
      to
      <Input type="time" aria-label={`End of ${name}`} value={closeTime} disabled={disabled} className="w-28" onChange={(e) => onChange({ openTime, closeTime: e.target.value })} />
      {allDay ? <span className="text-xs">all day</span> : openTime && closeTime && closeTime < openTime && <span className="text-xs">the next day</span>}
    </span>
  )
}

function Remove({ label, onClick, disabled }: { label: string; onClick: () => void; disabled: boolean }) {
  return <Button type="button" variant="ghost" size="icon-sm" aria-label={label} onClick={onClick} disabled={disabled}><X className="size-3.5" /></Button>
}
