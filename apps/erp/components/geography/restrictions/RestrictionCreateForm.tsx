"use client"

import { useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2 } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Textarea } from "@/components/ui/textarea"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchableSelect } from "@/components/shared/SearchableSelect"
import { GEOGRAPHIC_RESTRICTION_CATEGORIES } from "@repo/types/admin-app"
import type {
  CreateGeographicRestrictionRequest, GeographicRestriction, GeographicRestrictionCategory, GeographicRestrictionEffects,
  MarketplaceAreaBoundary, MarketplaceAreaState,
} from "@repo/types/admin-app"
import { DynamicAreaMap } from "../markets/DynamicAreaMap"
import { AreaApiError, restrictionRequest } from "../markets/api"
import { CATEGORY_LABELS, EFFECT_LABELS, utcInputToIso } from "./restrictions"

interface Props {
  countries: { id: string; name: string; code: string }[]
  areas    : { id: string; name: string; countryName: string; boundaries: MarketplaceAreaBoundary | null; state: MarketplaceAreaState }[]
  zones    : { id: string; name: string; areaName: string }[]
}

type Kind = "BOUNDARY" | "MARKETPLACE_AREA" | "OPERATIONAL_ZONE"

const NO_EFFECTS: GeographicRestrictionEffects = {
  blocksRegistration: false, blocksOrdering: false, blocksPlatformDelivery: false, blocksMerchantDelivery: false, blocksPickup: false,
}

/**
 * A client-side preview only: it gathers the fields and says what is missing.
 * The server decides every rule (exactly one target, the window, the target's
 * lifecycle, scope) and its refusal is shown as it comes.
 */
export function RestrictionCreateForm({ countries, areas, zones }: Props) {
  const router = useRouter()
  const [kind, setKind] = useState<Kind>("MARKETPLACE_AREA")
  const [countryId, setCountryId] = useState("")
  const [areaId, setAreaId] = useState("")
  const [zoneId, setZoneId] = useState("")
  const [draft, setDraft] = useState<MarketplaceAreaBoundary | null>(null)
  const [category, setCategory] = useState<GeographicRestrictionCategory>("SECURITY")
  const [reason, setReason] = useState("")
  const [effects, setEffects] = useState<GeographicRestrictionEffects>(NO_EFFECTS)
  const [schedule, setSchedule] = useState(false)
  const [startsAt, setStartsAt] = useState("")
  const [ends, setEnds] = useState(false)
  const [endsAt, setEndsAt] = useState("")
  const [saving, setSaving] = useState(false)

  const anyEffect = Object.values(effects).some(Boolean)
  const targetOk = kind === "BOUNDARY" ? !!countryId && !!draft : kind === "MARKETPLACE_AREA" ? !!areaId : !!zoneId
  const ready = targetOk && anyEffect && reason.trim() !== "" && (!schedule || !!startsAt) && (!ends || !!endsAt)

  async function save() {
    const body: CreateGeographicRestrictionRequest = { category, reason: reason.trim(), effects,
      ...(kind === "BOUNDARY" ? { countryId, boundaries: draft! } : kind === "MARKETPLACE_AREA" ? { marketplaceAreaId: areaId } : { operationalZoneId: zoneId }),
      ...(schedule && startsAt ? { startsAt: utcInputToIso(startsAt) } : {}),
      ...(ends && endsAt ? { endsAt: utcInputToIso(endsAt) } : {}),
    }
    setSaving(true)
    try {
      const r = await restrictionRequest<GeographicRestriction>("", { method: "POST", body })
      toast.success(schedule ? "Restriction scheduled" : "Restriction created")
      router.push(`/geography/restrictions/${r.id}`)
    } catch (e) {
      toast.error("Couldn't create the restriction", { description: e instanceof Error ? e.message : undefined })
      if (e instanceof AreaApiError && e.status === 404) router.refresh()
    } finally {
      setSaving(false)
    }
  }

  return (
    <div className="grid gap-6 xl:grid-cols-[minmax(0,32rem)_1fr]">
      <div className="flex flex-col gap-4">
        <div className="grid gap-1.5">
          <Label>What is restricted</Label>
          <Select value={kind} onValueChange={(v) => setKind(v as Kind)}>
            <SelectTrigger aria-label="Target"><SelectValue /></SelectTrigger>
            <SelectContent>
              <SelectItem value="MARKETPLACE_AREA">A marketplace area</SelectItem>
              <SelectItem value="OPERATIONAL_ZONE">An operational zone</SelectItem>
              <SelectItem value="BOUNDARY">A shape I draw</SelectItem>
            </SelectContent>
          </Select>
        </div>

        {kind === "MARKETPLACE_AREA" && (
          <div className="grid gap-1.5">
            <Label>Marketplace area</Label>
            <SearchableSelect aria-label="Marketplace area" value={areaId} onChange={setAreaId}
              options={areas.map((a) => ({ value: a.id, label: a.name, hint: a.countryName }))}
              placeholder="Choose an area" searchPlaceholder="Search areas" />
            <p className="text-xs text-muted-foreground">The restriction covers the area as it is drawn when it is evaluated.</p>
          </div>
        )}
        {kind === "OPERATIONAL_ZONE" && (
          <div className="grid gap-1.5">
            <Label>Operational zone</Label>
            <SearchableSelect aria-label="Operational zone" value={zoneId} onChange={setZoneId}
              options={zones.map((z) => ({ value: z.id, label: z.name, hint: z.areaName }))}
              placeholder="Choose a zone" searchPlaceholder="Search zones" />
          </div>
        )}
        {kind === "BOUNDARY" && (
          <div className="grid gap-1.5">
            <Label>Country</Label>
            <SearchableSelect aria-label="Country" value={countryId} onChange={setCountryId}
              options={countries.map((c) => ({ value: c.id, label: c.name, hint: c.code }))}
              placeholder="Choose a country" searchPlaceholder="Search countries" />
            <p className="text-xs text-muted-foreground">
              Draw the shape on the map. It may lie inside or outside any area and cross zones; it does not split them.
            </p>
          </div>
        )}

        <div className="grid gap-1.5">
          <Label>Category</Label>
          <Select value={category} onValueChange={(v) => setCategory(v as GeographicRestrictionCategory)}>
            <SelectTrigger aria-label="Category"><SelectValue /></SelectTrigger>
            <SelectContent>
              {GEOGRAPHIC_RESTRICTION_CATEGORIES.map((c) => <SelectItem key={c} value={c}>{CATEGORY_LABELS[c]}</SelectItem>)}
            </SelectContent>
          </Select>
        </div>

        <div className="grid gap-1.5">
          <Label htmlFor="r-reason">Reason (internal)</Label>
          <Textarea id="r-reason" value={reason} maxLength={500} onChange={(e) => setReason(e.target.value)}
            placeholder="Why this is restricted. Never shown to merchants or customers." />
        </div>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">What it blocks</legend>
          {(Object.keys(EFFECT_LABELS) as (keyof GeographicRestrictionEffects)[]).map((k) => (
            <label key={k} className="flex items-center gap-2 text-sm">
              <input type="checkbox" checked={effects[k]} onChange={(e) => setEffects({ ...effects, [k]: e.target.checked })} />
              {EFFECT_LABELS[k]}
            </label>
          ))}
          <p className="text-xs text-muted-foreground">Tick both delivery options to block all delivery. At least one is required.</p>
        </fieldset>

        <fieldset className="grid gap-2">
          <legend className="text-sm font-medium">When</legend>
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={schedule} onChange={(e) => setSchedule(e.target.checked)} />
            Start later (otherwise it starts now)
          </label>
          {schedule && (
            <div className="grid gap-1"><Label htmlFor="r-start" className="text-xs">Starts (UTC)</Label>
              <Input id="r-start" type="datetime-local" value={startsAt} onChange={(e) => setStartsAt(e.target.value)} /></div>
          )}
          <label className="flex items-center gap-2 text-sm">
            <input type="checkbox" checked={ends} onChange={(e) => setEnds(e.target.checked)} />
            End automatically (otherwise it lasts until lifted)
          </label>
          {ends && (
            <div className="grid gap-1"><Label htmlFor="r-end" className="text-xs">Ends (UTC)</Label>
              <Input id="r-end" type="datetime-local" value={endsAt} onChange={(e) => setEndsAt(e.target.value)} /></div>
          )}
        </fieldset>

        <div className="flex gap-2">
          <Button onClick={save} disabled={saving || !ready}>
            {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}{schedule ? "Schedule restriction" : "Create restriction"}
          </Button>
          <Button variant="outline" onClick={() => router.push("/geography/restrictions")} disabled={saving}>Cancel</Button>
        </div>
      </div>

      <DynamicAreaMap
        context={areas.map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))}
        editing={kind === "BOUNDARY"} draft={null} draftVersion={0} onDraftChange={setDraft}
        className="h-[520px]" />
    </div>
  )
}
