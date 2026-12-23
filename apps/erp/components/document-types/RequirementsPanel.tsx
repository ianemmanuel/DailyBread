"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { History, Loader2, Pencil, Plus, Square } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Dialog, DialogContent, DialogDescription, DialogFooter, DialogHeader, DialogTitle } from "@/components/ui/dialog"
import { Picker, RequirementFields, draftOf, newTerms, termsOf, termsProblem, type TermsDraft } from "./RequirementFields"
import { ImpactNotice, useImpact } from "./RequirementImpact"
import { ACTION_LABEL, METHOD_LABEL, RULE_STATE, SEVERITY_LABEL, appliesTo, moment, ruleNecessity } from "@/lib/documents/labels"
import type { AcknowledgedImpact } from "@repo/types/admin-app"
import type { DocumentTypeConfig, RequirementRule } from "@/types/document-type.types"

export interface Choice { id: string; name: string }

interface Props {
  documentType    : DocumentTypeConfig
  merchantTypes   : Choice[]
  cities          : Choice[]
  operatingFormats: Choice[]
  canWrite        : boolean
  /** The viewer may loosen or end what the law requires. */
  canChangeLaw    : boolean
}

const ANY = "any"
type Form = { mode: "add" } | { mode: "edit" | "end"; rule: RequirementRule }

function summary(r: RequirementRule): string {
  return [
    `${SEVERITY_LABEL[r.severity]} severity`,
    r.requiresExpiry ? `warned ${r.expiryWarningDays} days before expiry` : "no expiry date",
    r.gracePeriodDays > 0 ? `${r.gracePeriodDays} days of grace` : "no grace period",
    `then: ${ACTION_LABEL[r.enforcementAction].toLowerCase()}`,
    `verified: ${METHOD_LABEL[r.verificationMethod].toLowerCase()}`,
  ].join(" · ")
}

/**
 * Who is asked for the document, and on what terms. A rule is never overwritten:
 * a change is its next version, from now or a later day, and every version stays
 * readable below.
 */
export function RequirementsPanel({ documentType, merchantTypes, cities, operatingFormats, canWrite, canChangeLaw }: Props) {
  const router = useRouter()
  const [form, setForm]       = useState<Form | null>(null)
  const [terms, setTerms]     = useState<TermsDraft>(newTerms)
  const [who, setWho]         = useState({ merchantTypeId: ANY, cityId: ANY, operatingFormatId: ANY })
  const [reason, setReason]   = useState("")
  const [error, setError]     = useState<string | null>(null)
  const [pending, setPending] = useState(false)
  const [showHistory, setShowHistory] = useState(false)
  const { impact, seen, setSeen, reset, preview, make } = useImpact()

  const outlet   = documentType.scope === "OUTLET"
  const editable = canWrite && documentType.status === "ACTIVE" && (outlet || documentType.scope === "MERCHANT")
  // A change is made from a rule's last version: the scheduled one when there is one.
  const latest = (r: RequirementRule) => !documentType.requirements.some((x) => x.ruleId === r.ruleId && x.version > r.version)

  // The legal versions of a rule that still stand, a scheduled softer one or not.
  const lawOf = (r: RequirementRule) => documentType.requirements.filter((x) => x.ruleId === r.ruleId && x.legallyMandatory)
  const base  = `/api/document-types/${documentType.id}/requirements`
  const ending = (rule: RequirementRule) => (why: string, acknowledgedImpact?: AcknowledgedImpact) => ({ reason: why, version: rule.version, acknowledgedImpact })

  async function start(next: Form) {
    setForm(next); setError(null); setReason(""); reset()
    setWho({ merchantTypeId: ANY, cityId: ANY, operatingFormatId: ANY })
    setTerms(next.mode === "add" ? newTerms : draftOf(next.rule))
    if (next.mode === "end") {
      const res = await preview(`${base}/${next.rule.ruleId}/end`, "POST", ending(next.rule))
      if (!res.ok) setError(res.message)
    }
  }

  async function submit() {
    if (!form) return
    if (form.mode !== "end" && termsProblem(terms)) return setError(termsProblem(terms))
    if (form.mode !== "add" && reason.trim().length < 5) return setError("Say why, in at least 5 characters.")
    if (impact?.legalPolicy && !canChangeLaw) return setError("Changing what the law requires of merchants needs the legal policy permission.")
    setPending(true); setError(null)
    const why = reason.trim()
    const res = form.mode === "add"
      ? await make(base, "POST", (changeReason, acknowledgedImpact) => ({
          ...termsOf(terms), changeReason: changeReason || undefined, acknowledgedImpact,
          ...Object.fromEntries(Object.entries(who).filter(([, v]) => v !== ANY)),
        }), why)
      : form.mode === "edit"
        ? await make(`${base}/${form.rule.ruleId}`, "PUT", (changeReason, acknowledgedImpact) => ({ ...termsOf(terms), version: form.rule.version, changeReason, acknowledgedImpact }), why)
        : await make(`${base}/${form.rule.ruleId}/end`, "POST", ending(form.rule), why)
    setPending(false)
    if (!res) return // its impact is on screen now
    if (!res.ok) return setError(res.message)
    toast.success(form.mode === "add" ? "Requirement added" : form.mode === "edit" ? "Requirement changed" : "Requirement ended")
    setForm(null)
    router.refresh()
  }

  const everyone = (label: string, list: Choice[]): [string, string][] => [[ANY, label], ...list.map((c): [string, string] => [c.id, c.name])]

  return (
    <div className="admin-card space-y-4">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h2 className="text-sm font-semibold text-foreground">Requirements</h2>
          <p className="text-xs text-muted-foreground">The most specific rule that fits decides (city, then category, then format). What the law requires always stands.</p>
        </div>
        {editable && (
          <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => start({ mode: "add" })}>
            <Plus className="h-3.5 w-3.5" />Add requirement
          </Button>
        )}
      </div>

      {documentType.scope === "CITY" && (
        <p className="rounded-xl border border-warning/30 bg-warning-bg px-3.5 py-3 text-sm text-foreground">
          City scope is no longer used, so nobody is asked for this document. Move it to outlet scope, then add a requirement for the city.
        </p>
      )}
      {documentType.scope === "PAYOUT_ACCOUNT" && (
        <p className="text-sm text-muted-foreground">Finance asks for this proof when a payout account is verified by hand. It has no compliance requirements.</p>
      )}
      {documentType.requirements.length === 0 && documentType.scope !== "CITY" && documentType.scope !== "PAYOUT_ACCOUNT" && (
        <p className="text-sm text-muted-foreground">Nobody is asked for this document.</p>
      )}

      <ul className="space-y-2">
        {documentType.requirements.map((r) => (
          <li key={r.id} className="flex flex-wrap items-start justify-between gap-3 rounded-xl border border-border px-3.5 py-3">
            <div className="min-w-0 space-y-1">
              <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                {appliesTo(r)}
                <span className={ruleNecessity(r).cls}>{ruleNecessity(r).label}</span>
                {r.state !== "IN_FORCE" && <span className={RULE_STATE[r.state].cls}>{RULE_STATE[r.state].label} from {moment(r.effectiveFrom)}</span>}
                {r.state === "IN_FORCE" && r.effectiveTo && <span className="badge-info">Until {moment(r.effectiveTo)}</span>}
              </p>
              <p className="text-xs text-muted-foreground">{summary(r)}</p>
              <p className="text-xs text-muted-foreground">Version {r.version}{r.createdByName ? `, by ${r.createdByName}` : ""}</p>
            </div>
            {editable && latest(r) && !r.effectiveTo && (
              <div className="flex shrink-0 gap-1.5">
                <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full" onClick={() => start({ mode: "edit", rule: r })}><Pencil className="h-3.5 w-3.5" />Change</Button>
                <Button type="button" size="sm" variant="outline" className="gap-1.5 rounded-full text-destructive"
                  disabled={!canChangeLaw && lawOf(r).length > 0} title={!canChangeLaw && lawOf(r).length > 0 ? "The law requires this document. Ending that needs the legal policy permission." : undefined}
                  onClick={() => start({ mode: "end", rule: r })}><Square className="h-3.5 w-3.5" />End</Button>
              </div>
            )}
          </li>
        ))}
      </ul>

      {(documentType.history?.length ?? 0) > 0 && (
        <div className="space-y-2 border-t border-border pt-3">
          <Button type="button" variant="ghost" size="sm" className="gap-1.5 rounded-full" aria-expanded={showHistory} onClick={() => setShowHistory(!showHistory)}>
            <History className="h-3.5 w-3.5" />{showHistory ? "Hide" : "Show"} every version ({documentType.history!.length})
          </Button>
          {showHistory && (
            <ol className="space-y-2">
              {documentType.history!.map((r) => (
                <li key={r.id} className="rounded-xl bg-muted/30 px-3.5 py-2.5 text-xs text-muted-foreground">
                  <p className="flex flex-wrap items-center gap-1.5 text-foreground">
                    <span className="font-medium">{appliesTo(r)}, version {r.version}</span>
                    <span className={RULE_STATE[r.state].cls}>{RULE_STATE[r.state].label}</span>
                    <span className={ruleNecessity(r).cls}>{ruleNecessity(r).label}</span>
                  </p>
                  <p className="mt-0.5">{summary(r)}</p>
                  <p className="mt-0.5">{moment(r.effectiveFrom)} to {r.effectiveTo ? moment(r.effectiveTo) : "now"}{r.createdByName ? `, by ${r.createdByName}` : ""}</p>
                  {r.changeReason && <p className="mt-0.5 text-foreground">{r.changeReason}</p>}
                </li>
              ))}
            </ol>
          )}
        </div>
      )}

      <Dialog open={form !== null} onOpenChange={(o) => !o && !pending && setForm(null)}>
        {form && (
          <DialogContent className="rounded-2xl sm:max-w-xl">
            <DialogHeader>
              <DialogTitle>{form.mode === "add" ? "Add a requirement" : form.mode === "edit" ? "Change this requirement" : "End this requirement?"}</DialogTitle>
              <DialogDescription>
                {form.mode === "add"
                  ? "Leave the choices on everyone to ask the whole country."
                  : form.mode === "edit"
                    ? `For ${appliesTo(form.rule).toLowerCase()}. This adds version ${form.rule.version + 1}; applications already submitted keep the version they were submitted with.`
                    : `${appliesTo(form.rule)} will no longer be asked for this document by this rule.`}
              </DialogDescription>
            </DialogHeader>
            <div className="max-h-[60vh] space-y-3 overflow-y-auto pr-1">
              {form.mode === "add" && (
                <div className="grid gap-3 sm:grid-cols-2">
                  <Picker id="req-type" label="Merchant category" value={who.merchantTypeId} onChange={(v) => setWho({ ...who, merchantTypeId: v })} options={everyone("Every category", merchantTypes)} />
                  {outlet && <Picker id="req-city" label="City" value={who.cityId} onChange={(v) => setWho({ ...who, cityId: v })} options={everyone("Every city", cities)} />}
                  {outlet && <Picker id="req-format" label="Operating format" value={who.operatingFormatId} onChange={(v) => setWho({ ...who, operatingFormatId: v })} options={everyone("Every format", operatingFormats)} />}
                </div>
              )}
              {form.mode !== "end" && <RequirementFields scope={documentType.scope} terms={terms} onChange={setTerms} />}
              {impact && <ImpactNotice impact={impact} seen={seen} onSeen={setSeen} />}
              <div className="space-y-1.5">
                <Label className="text-xs" htmlFor="req-reason">{impact ? "Justification" : "Reason"} {form.mode === "add" && !impact ? "(optional)" : "*"}</Label>
                <Textarea id="req-reason" value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-16 text-sm" placeholder="Kept with the version" />
              </div>
              {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            </div>
            <DialogFooter>
              <Button type="button" variant="outline" className="rounded-full" disabled={pending} onClick={() => setForm(null)}>Cancel</Button>
              <Button type="button" variant={form.mode === "end" ? "destructive" : "default"} className="gap-1.5 rounded-full" disabled={pending} onClick={submit}>
                {pending && <Loader2 className="h-4 w-4 animate-spin" />}{form.mode === "add" ? "Add" : form.mode === "edit" ? "Save new version" : "End requirement"}
              </Button>
            </DialogFooter>
          </DialogContent>
        )}
      </Dialog>
    </div>
  )
}
