"use client"

import { useEffect, useState } from "react"
import { Loader2 } from "lucide-react"
import { Picker } from "./RequirementFields"
import type { Choice } from "./RequirementsPanel"
import { ACTION_LABEL, SEVERITY_LABEL, ruleNecessity } from "@/lib/documents/labels"
import { send } from "@/lib/api/send"
import type { ResolvedRequirement } from "@/types/document-type.types"

const NONE = "none"

/** What a given merchant or outlet would be asked for now, resolved by the server with the rules everything else uses. */
export function RequirementPreview({ countryId, merchantTypes, cities, operatingFormats }: { countryId: string; merchantTypes: Choice[]; cities: Choice[]; operatingFormats: Choice[] }) {
  const [scope, setScope] = useState<"MERCHANT" | "OUTLET">("MERCHANT")
  const [facts, setFacts] = useState({ merchantTypeId: NONE, cityId: NONE, operatingFormatId: NONE })
  const [state, setState] = useState<{ rows: ResolvedRequirement[] | null; error: string | null }>({ rows: null, error: null })

  useEffect(() => {
    let stale = false
    const q = new URLSearchParams({ countryId, scope })
    for (const [k, v] of Object.entries(facts)) if (v !== NONE && (scope === "OUTLET" || k === "merchantTypeId")) q.set(k, v)
    send<ResolvedRequirement[]>(`/api/document-types/requirements?${q}`).then((res) => {
      if (!stale) setState(res.ok ? { rows: res.data, error: null } : { rows: null, error: res.message })
    })
    return () => { stale = true }
  }, [countryId, scope, facts])

  const opts = (label: string, list: Choice[]): [string, string][] => [[NONE, label], ...list.map((c): [string, string] => [c.id, c.name])]

  return (
    <div className="admin-card space-y-3">
      <div>
        <h2 className="text-sm font-semibold text-foreground">Check what someone is asked for</h2>
        <p className="text-xs text-muted-foreground">The requirements in force now, put together as they are for a real merchant or outlet.</p>
      </div>
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        <Picker id="pv-scope" label="For" value={scope} onChange={(v) => setScope(v as typeof scope)} options={[["MERCHANT", "A merchant"], ["OUTLET", "An outlet"]]} />
        <Picker id="pv-type" label="Merchant category" value={facts.merchantTypeId} onChange={(v) => setFacts({ ...facts, merchantTypeId: v })} options={opts("Not chosen", merchantTypes)} />
        {scope === "OUTLET" && <Picker id="pv-city" label="City" value={facts.cityId} onChange={(v) => setFacts({ ...facts, cityId: v })} options={opts("Not chosen", cities)} />}
        {scope === "OUTLET" && <Picker id="pv-format" label="Operating format" value={facts.operatingFormatId} onChange={(v) => setFacts({ ...facts, operatingFormatId: v })} options={opts("Not chosen", operatingFormats)} />}
      </div>
      {state.error && <p role="alert" className="text-sm text-destructive">{state.error}</p>}
      {!state.rows && !state.error && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" aria-label="Loading" />}
      {state.rows?.length === 0 && <p className="text-sm text-muted-foreground">No documents are asked for.</p>}
      {state.rows && state.rows.length > 0 && (
        <ul className="divide-y divide-border/60">
          {state.rows.map((r) => (
            <li key={r.documentTypeId} className="flex flex-wrap items-center justify-between gap-2 py-2 text-sm">
              <span className="font-medium text-foreground">{r.name}</span>
              <span className="flex flex-wrap items-center gap-1.5 text-xs text-muted-foreground">
                {SEVERITY_LABEL[r.severity]} · {r.gracePeriodDays} days of grace · {ACTION_LABEL[r.enforcementAction]}
                <span className={ruleNecessity(r).cls}>{ruleNecessity(r).label}</span>
              </span>
            </li>
          ))}
        </ul>
      )}
    </div>
  )
}
