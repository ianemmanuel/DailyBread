"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Pencil, Plus } from "lucide-react"
import type { OutletReadinessLevels, OutletReadinessPolicy, OutletReadinessPolicyList } from "@repo/types/admin-app"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { Sheet, SheetContent, SheetDescription, SheetFooter, SheetHeader, SheetTitle } from "@/components/ui/sheet"
import type { RequirementChoices } from "@/lib/documents/choices"

/*
 * What outlets need before they trade, in one country. The server combines the
 * policies (the strictest level stands) and holds what applies everywhere; this
 * only states and shows them.
 */

const LEVEL = { ADVISORY: "For information", REVIEW: "An admin decides without it", REQUIRED: "Required" } as const
const LEVELS: { key: keyof OutletReadinessLevels; label: string; options: Record<string, string> }[] = [
  { key: "activation", label: "Activation", options: { AUTOMATIC: "By itself, once ready", MANUAL: "By an admin" } },
  { key: "finance",    label: "Verified payout account", options: LEVEL },
  { key: "catalogue",  label: "A dish on sale", options: LEVEL },
  { key: "inspection", label: "Premises inspection", options: { REQUIRED: "Required" } },
]
/** The server's own limits; it decides. */
const LEGAL_BASIS = { min: 10, max: 500 }
/** Radix Select has no empty value. */
const UNSET = "-"

type Editing = OutletReadinessPolicy | "new" | null
const SCOPE = [["cityId", "cities", "City"], ["merchantTypeId", "merchantTypes", "Business type"], ["operatingFormatId", "operatingFormats", "Operating format"]] as const

interface Props {
  country  : { id: string; name: string }
  policies : OutletReadinessPolicy[]
  fallback : OutletReadinessPolicyList["default"]
  choices  : RequirementChoices
  canManage: boolean
}

function coverage(p: OutletReadinessPolicy, country: string, choices: RequirementChoices): string {
  const parts = SCOPE.filter(([field]) => p[field]).map(([field, list, label]) =>
    choices[list].find((o) => o.id === p[field])?.name ?? `${label} no longer offered`)
  return parts.length ? parts.join(" · ") : `All of ${country}`
}

async function send(url: string, method: string, body: object): Promise<string | null> {
  try {
    const res = await fetch(url, { method, headers: { "Content-Type": "application/json" }, body: JSON.stringify(body) })
    if (res.ok) return null
    const data = await res.json().catch(() => ({}))
    return data.errors?.[0]?.message ? `${data.errors[0].field}: ${data.errors[0].message}` : data.message ?? "The change failed."
  } catch {
    return "Network error. Please try again."
  }
}

export function ReadinessPolicies({ country, policies, fallback, choices, canManage }: Props) {
  const [editing, setEditing] = useState<Editing>(null)
  return (
    <div className="space-y-4">
      <div className="admin-card space-y-2 text-sm">
        <h2 className="font-semibold text-foreground">Without a policy</h2>
        <p className="text-muted-foreground">
          Every outlet needs an active merchant with a public profile, opening hours, approved documents and an area that takes orders. No policy can lift those.
          A payout account decides whether we can pay a merchant, not whether it may sell.
        </p>
        <Levels levels={{ ...fallback, inspection: null }} />
      </div>

      <div className="flex items-center justify-between">
        <h2 className="text-sm font-semibold text-foreground">Policies in {country.name}</h2>
        {canManage && <Button type="button" size="sm" className="gap-1.5 rounded-full" onClick={() => setEditing("new")}><Plus className="h-4 w-4" />New policy</Button>}
      </div>
      {policies.length === 0
        ? <p className="text-sm text-muted-foreground">None. The levels above apply to every outlet here.</p>
        : (
          <div className="grid gap-4 md:grid-cols-2">
            {policies.map((p) => (
              <article key={p.id} className="admin-card space-y-2 text-sm">
                <header className="flex items-start justify-between gap-3">
                  <h3 className="font-semibold text-foreground">{coverage(p, country.name, choices)}</h3>
                  {canManage && <Button type="button" variant="ghost" size="icon" aria-label={`Edit the policy for ${coverage(p, country.name, choices)}`} onClick={() => setEditing(p)}><Pencil className="h-3.5 w-3.5" /></Button>}
                </header>
                <Levels levels={p} />
                <p className="text-xs text-muted-foreground">{p.reason}</p>
                {p.financeLegalBasis && <p className="text-xs text-muted-foreground"><span className="font-medium text-foreground">Payout account required by:</span> {p.financeLegalBasis}</p>}
              </article>
            ))}
          </div>
        )}
      <p className="text-xs text-muted-foreground">Where several policies cover an outlet, the strictest level stands. A change applies to outlets not yet activated.</p>
      {editing && <PolicySheet policy={editing === "new" ? null : editing} country={country} choices={choices} onClose={() => setEditing(null)} />}
    </div>
  )
}

function Levels({ levels }: { levels: OutletReadinessLevels }) {
  return (
    <dl className="grid grid-cols-2 gap-x-4 gap-y-1 text-xs">
      {LEVELS.filter(({ key }) => levels[key]).map(({ key, label, options }) => (
        <div key={key} className="contents">
          <dt className="text-muted-foreground">{label}</dt>
          <dd className="font-medium text-foreground">{options[levels[key]!]}</dd>
        </div>
      ))}
    </dl>
  )
}

function Choice({ id, label, value, unset, options, onChange }: {
  id: string; label: string; value: string; unset: string; options: [string, string][]; onChange: (v: string) => void
}) {
  return (
    <div className="space-y-1.5">
      <Label className="text-xs" htmlFor={id}>{label}</Label>
      <Select value={value} onValueChange={onChange}>
        <SelectTrigger id={id} className="w-full rounded-xl text-sm"><SelectValue /></SelectTrigger>
        <SelectContent className="rounded-xl">
          <SelectItem value={UNSET}>{unset}</SelectItem>
          {options.map(([v, text]) => <SelectItem key={v} value={v}>{text}</SelectItem>)}
        </SelectContent>
      </Select>
    </div>
  )
}

function PolicySheet({ policy, country, choices, onClose }: {
  policy: OutletReadinessPolicy | null; country: Props["country"]; choices: RequirementChoices; onClose: () => void
}) {
  const router = useRouter()
  const [scope, setScope] = useState({ cityId: UNSET, merchantTypeId: UNSET, operatingFormatId: UNSET })
  const [levels, setLevels] = useState<Record<string, string>>(() => Object.fromEntries(LEVELS.map(({ key }) => [key, policy?.[key] ?? UNSET])))
  const [reason, setReason] = useState("")
  const [basis, setBasis]   = useState(policy?.financeLegalBasis ?? "")
  const [error, setError]   = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const orNull = (o: Record<string, string>) => Object.fromEntries(Object.entries(o).map(([k, v]) => [k, v === UNSET ? null : v]))

  async function run(url: string, method: string, body: object, done: string) {
    setSaving(true)
    const failed = await send(url, method, body)
    setSaving(false)
    setError(failed)
    if (failed) return
    toast.success(done)
    onClose()
    router.refresh()
  }
  const base = "/api/merchants/readiness-policies"
  function submit(e: React.FormEvent) {
    e.preventDefault()
    const financeLegalBasis = levels.finance === "REQUIRED" ? basis : null
    void (policy
      ? run(`${base}/${policy.id}`, "PUT", { ...orNull(levels), financeLegalBasis, reason, updatedAt: policy.updatedAt }, "Policy updated")
      : run(base, "POST", { countryId: country.id, ...orNull(scope), ...orNull(levels), financeLegalBasis, reason }, "Policy added"))
  }

  return (
    <Sheet open onOpenChange={(o) => !o && !saving && onClose()}>
      <SheetContent className="flex w-full flex-col gap-0 sm:max-w-md">
        <SheetHeader>
          <SheetTitle>{policy ? "Edit policy" : "New readiness policy"}</SheetTitle>
          <SheetDescription>{policy ? coverage(policy, country.name, choices) : `For outlets in ${country.name}. Narrow it, or leave it for all of them.`}</SheetDescription>
        </SheetHeader>
        <form id="readiness-policy" onSubmit={submit} className="flex-1 space-y-3 overflow-y-auto px-4 py-3">
          {!policy && SCOPE.map(([field, list, label]) => (
            <Choice key={field} id={field} label={label} value={scope[field]} unset="Any" options={choices[list].map((o) => [o.id, o.name])}
              onChange={(v) => setScope((s) => ({ ...s, [field]: v }))} />
          ))}
          {LEVELS.map(({ key, label, options }) => (
            <Choice key={key} id={key} label={label} value={levels[key]!} unset="Not stated here" options={Object.entries(options)}
              onChange={(v) => setLevels((l) => ({ ...l, [key]: v }))} />
          ))}
          {levels.finance === "REQUIRED" && (
            <div className="space-y-1.5">
              <Label className="text-xs" htmlFor="policy-legal-basis">Law or regulation that requires it *</Label>
              <Textarea id="policy-legal-basis" required minLength={LEGAL_BASIS.min} maxLength={LEGAL_BASIS.max} value={basis} onChange={(e) => setBasis(e.target.value)}
                aria-describedby="policy-legal-basis-note" className="min-h-16 text-sm" />
              <p id="policy-legal-basis-note" className="text-xs text-muted-foreground">
                Name the act and section. An outlet without a verified payout account will not start here at all. If no law asks for one, choose “{LEVEL.REVIEW}”.
              </p>
            </div>
          )}
          <div className="space-y-1.5">
            <Label className="text-xs" htmlFor="policy-reason">Why *</Label>
            <Textarea id="policy-reason" required maxLength={500} value={reason} onChange={(e) => setReason(e.target.value)} className="min-h-20 text-sm" />
          </div>
          {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
        </form>
        <SheetFooter className="flex-row justify-end gap-2 border-t border-border">
          {policy && (
            <Button type="button" variant="warning" className="mr-auto rounded-full" disabled={saving || !reason.trim()}
              onClick={() => void run(`${base}/${policy.id}/end`, "POST", { reason, updatedAt: policy.updatedAt }, "Policy ended")}>
              End policy
            </Button>
          )}
          <Button type="button" variant="outline" className="rounded-full" disabled={saving} onClick={onClose}>Cancel</Button>
          <Button type="submit" form="readiness-policy" className="gap-1.5 rounded-full" disabled={saving}>
            {saving && <Loader2 className="h-4 w-4 animate-spin" />}Save
          </Button>
        </SheetFooter>
      </SheetContent>
    </Sheet>
  )
}
