"use client"

import type { ReactNode } from "react"
import { Checkbox } from "@/components/ui/checkbox"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { ACTION_LABEL, METHOD_LABEL, SEVERITY_LABEL } from "@/lib/documents/labels"
import type { DocumentTypeScope, RequirementRule, RequirementTerms } from "@/types/document-type.types"

/** A requirement's terms while they are typed: numbers as text, the day it starts as a date. */
export interface TermsDraft extends Omit<RequirementTerms, "expiryWarningDays" | "gracePeriodDays" | "effectiveFrom" | "changeReason"> {
  expiryWarningDays: string
  gracePeriodDays  : string
  startsOn         : string
}

export const newTerms: TermsDraft = {
  isRequired: true, legallyMandatory: false, verificationMethod: "MANUAL", severity: "MEDIUM", requiresExpiry: true,
  expiryWarningDays: "30", gracePeriodDays: "0", enforcementAction: "WARN", startsOn: "",
}

export const draftOf = (r: RequirementRule): TermsDraft => ({
  isRequired: r.isRequired, legallyMandatory: r.legallyMandatory, verificationMethod: r.verificationMethod, severity: r.severity, requiresExpiry: r.requiresExpiry,
  expiryWarningDays: String(r.expiryWarningDays), gracePeriodDays: String(r.gracePeriodDays), enforcementAction: r.enforcementAction, startsOn: "",
})

/** What the server is sent. Without a start day it comes into force as soon as it may: at once, or after the notice it takes. */
export function termsOf({ startsOn, expiryWarningDays, gracePeriodDays, ...rest }: TermsDraft): RequirementTerms {
  return {
    ...rest,
    expiryWarningDays: Number(expiryWarningDays),
    gracePeriodDays  : Number(gracePeriodDays),
    ...(startsOn ? { effectiveFrom: new Date(`${startsOn}T00:00:00`).toISOString() } : {}),
  }
}

/** Mirrors the server's own check; the server's answer is what counts. */
export function termsProblem(t: TermsDraft): string | null {
  for (const [label, v] of [["Expiry warning", t.expiryWarningDays], ["Grace period", t.gracePeriodDays]] as const) {
    if (!/^\d{1,3}$/.test(v) || Number(v) > 365) return `${label} must be 0 to 365 days`
  }
  if (t.legallyMandatory && Number(t.gracePeriodDays) !== 0) return "What the law requires has no grace period"
  return null
}

export function Picker({ id, label, value, onChange, options, disabled }: {
  id: string; label: string; value: string; onChange: (v: string) => void; options: [string, string][]; disabled?: boolean
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs" htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange} disabled={disabled}>
        <SelectTrigger id={id} className="w-full rounded-xl text-sm"><SelectValue /></SelectTrigger>
        <SelectContent className="rounded-xl">
          {options.map(([v, text]) => <SelectItem key={v} value={v} className="rounded-lg">{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

const Tick = ({ checked, onChange, disabled, children }: { checked: boolean; onChange: (v: boolean) => void; disabled?: boolean; children: ReactNode }) => (
  <label className="flex items-center gap-2 text-sm text-foreground">
    <Checkbox checked={checked} disabled={disabled} onCheckedChange={(c) => onChange(c === true)} />
    {children}
  </label>
)

/** The terms of one requirement: the same fields for a new one and for its next version. */
export function RequirementFields({ scope, terms, onChange }: { scope: DocumentTypeScope; terms: TermsDraft; onChange: (t: TermsDraft) => void }) {
  const set = (patch: Partial<TermsDraft>) => onChange({ ...terms, ...patch })
  const actions = (Object.entries(ACTION_LABEL) as [string, string][]).filter(([v]) => v !== (scope === "OUTLET" ? "SUSPEND_MERCHANT" : "SUSPEND_OUTLET"))

  return (
    <div className="space-y-3">
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2">
        <Tick checked={terms.isRequired} disabled={terms.legallyMandatory} onChange={(isRequired) => set({ isRequired })}>Required</Tick>
        <Tick checked={terms.legallyMandatory} onChange={(legallyMandatory) => set(legallyMandatory ? { legallyMandatory, isRequired: true, gracePeriodDays: "0" } : { legallyMandatory })}>
          Required by law
        </Tick>
        <Tick checked={terms.requiresExpiry} onChange={(requiresExpiry) => set({ requiresExpiry })}>Has an expiry date</Tick>
      </div>
      {terms.legallyMandatory && (
        <p className="text-xs text-muted-foreground">Nobody can waive it or approve an application without it, and no narrower rule can make it optional. It has no grace period.</p>
      )}

      <div className="grid gap-3 sm:grid-cols-2">
        <Picker id="req-severity" label="Severity" value={terms.severity} onChange={(v) => set({ severity: v as TermsDraft["severity"] })} options={Object.entries(SEVERITY_LABEL)} />
        <Picker id="req-method" label="Verified" value={terms.verificationMethod} onChange={(v) => set({ verificationMethod: v as TermsDraft["verificationMethod"] })} options={Object.entries(METHOD_LABEL)} />
        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="req-warning">Warn before expiry (days)</Label>
          <Input id="req-warning" type="number" min={0} max={365} value={terms.expiryWarningDays} disabled={!terms.requiresExpiry}
            onChange={(e) => set({ expiryWarningDays: e.target.value })} className="rounded-xl text-sm" />
        </div>
        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="req-grace">Grace period (days)</Label>
          <Input id="req-grace" type="number" min={0} max={365} value={terms.gracePeriodDays} disabled={terms.legallyMandatory} onChange={(e) => set({ gracePeriodDays: e.target.value })} className="rounded-xl text-sm" />
        </div>
        <Picker id="req-action" label="When the grace period ends" value={terms.enforcementAction} onChange={(v) => set({ enforcementAction: v as TermsDraft["enforcementAction"] })} options={actions} />
        <div className="space-y-1.5">
          <Label className="text-xs" htmlFor="req-starts">In force from (empty: as soon as it may)</Label>
          <Input id="req-starts" type="date" value={terms.startsOn} onChange={(e) => set({ startsOn: e.target.value })} className="rounded-xl text-sm" />
        </div>
      </div>
      <p className="text-xs text-muted-foreground">Trading continues during the grace period. It also runs for merchants already trading when a new requirement comes into force. A change that can stop them takes two weeks&apos; notice.</p>
    </div>
  )
}
