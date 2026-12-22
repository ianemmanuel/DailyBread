"use client"

import * as React from "react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"

/** Asks for the date a chosen file expires, before it is uploaded. The backend refuses the document without it. */
export function ExpiryPrompt({ id, onSubmit, onCancel }: { id: string; onSubmit: (isoDate: string) => void; onCancel: () => void }) {
  const [date, setDate] = React.useState("")
  return (
    <div className="mt-3 flex flex-wrap items-end gap-2 border-t border-border pt-3">
      <div className="space-y-1">
        <Label className="text-xs" htmlFor={`exp-${id}`}>Expiry date on the document</Label>
        <Input id={`exp-${id}`} type="date" value={date} onChange={(e) => setDate(e.target.value)} className="h-9 w-44 text-sm" />
      </div>
      <Button type="button" size="sm" disabled={!date} onClick={() => onSubmit(new Date(date).toISOString())}>Upload</Button>
      <Button type="button" variant="ghost" size="sm" onClick={onCancel}>Cancel</Button>
    </div>
  )
}
