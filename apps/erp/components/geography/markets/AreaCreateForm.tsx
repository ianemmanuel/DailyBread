"use client"

import { useMemo, useState } from "react"
import { useRouter } from "next/navigation"
import { toast } from "sonner"
import { Loader2, Search } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Input } from "@/components/ui/input"
import { Label } from "@/components/ui/label"
import { Select, SelectContent, SelectItem, SelectTrigger, SelectValue } from "@/components/ui/select"
import { SearchableSelect } from "@/components/shared/SearchableSelect"
import type { MarketplaceArea, MarketplaceAreaBoundary, MarketplaceAreaOsmPreview } from "@repo/types/admin-app"
import { DynamicAreaMap } from "./DynamicAreaMap"
import type { ContextArea } from "./AreaMap"
import { areaRequest, AreaApiError } from "./api"

export interface CountryOption { id: string; name: string; code: string; timezones: string[] }

interface Props {
  countries: CountryOption[]
  context  : ContextArea[]
}

// Mirrors the backend's slug rule for a suggestion only; the backend decides (VALIDATION_ERROR).
function slugify(s: string) {
  return s.toLowerCase().normalize("NFKD").replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 64)
}

export function AreaCreateForm({ countries, context }: Props) {
  const router = useRouter()
  const [countryId, setCountryId] = useState(countries.length === 1 ? countries[0]!.id : "")
  const country = countries.find((c) => c.id === countryId)
  const [name, setName] = useState("")
  const [publicName, setPublicName] = useState("")
  const [slug, setSlug] = useState("")
  const [slugTouched, setSlugTouched] = useState(false)
  const [timezone, setTimezone] = useState("")
  const [draft, setDraft] = useState<MarketplaceAreaBoundary | null>(null)
  const [pushed, setPushed] = useState<{ geom: MarketplaceAreaBoundary | null; v: number }>({ geom: null, v: 0 })
  const [osmQ, setOsmQ] = useState("")
  const [searching, setSearching] = useState(false)
  const [saving, setSaving] = useState(false)

  const timezones = useMemo(() => country?.timezones ?? [], [country])

  function pickCountry(id: string) {
    setCountryId(id)
    const c = countries.find((x) => x.id === id)
    // A timezone that belongs to another country is replaced by this one's first.
    if (c && c.timezones.length > 0 && !c.timezones.includes(timezone)) setTimezone(c.timezones[0]!)
  }

  async function searchOsm() {
    if (!countryId || !osmQ.trim()) { toast.error("Pick a country and type a place name"); return }
    setSearching(true)
    try {
      const qs = new URLSearchParams({ countryId, q: osmQ.trim() })
      const res = await areaRequest<MarketplaceAreaOsmPreview | null>(`/osm-preview?${qs}`, { method: "GET" })
      if (!res) { toast.info("OpenStreetMap has no boundary for that name. Draw it by hand"); return }
      setPushed((p) => ({ geom: res.boundary, v: p.v + 1 }))
      toast.success("Boundary loaded from OpenStreetMap", { description: `${res.displayName}. Adjust it on the map before saving.` })
    } catch (e) {
      toast.error("Boundary search failed", { description: e instanceof Error ? e.message : undefined })
    } finally {
      setSearching(false)
    }
  }

  async function submit(e: React.FormEvent) {
    e.preventDefault()
    setSaving(true)
    try {
      const area = await areaRequest<MarketplaceArea>("", {
        method: "POST",
        body  : { countryId, name, publicName, slug, timezone, boundaries: draft },
      })
      toast.success("Marketplace area created as a draft")
      router.push(`/geography/markets/${area.id}`)
      router.refresh()
    } catch (err) {
      const title = err instanceof AreaApiError && err.code === "AREA_OVERLAP" ? "Overlaps another area" : "Couldn't create the area"
      toast.error(title, { description: err instanceof Error ? err.message : undefined })
    } finally {
      setSaving(false)
    }
  }

  return (
    <form onSubmit={submit} className="grid gap-6 lg:grid-cols-[360px_1fr]">
      <div className="flex flex-col gap-4">
        <div className="grid gap-1.5">
          <Label>Country</Label>
          <SearchableSelect aria-label="Country" value={countryId} onChange={pickCountry}
            options={countries.map((c) => ({ value: c.id, label: c.name, hint: c.code }))}
            placeholder="Choose a country" searchPlaceholder="Search countries" />
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="area-name">Operations name</Label>
          <Input id="area-name" value={name} onChange={(e) => setName(e.target.value)} placeholder="Nairobi Metro" />
          <p className="text-xs text-muted-foreground">Used inside the ERP. Unique in the country.</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="area-public">Public name</Label>
          <Input id="area-public" value={publicName}
            onChange={(e) => { setPublicName(e.target.value); if (!slugTouched) setSlug(slugify(e.target.value)) }}
            placeholder="Nairobi" />
          <p className="text-xs text-muted-foreground">What customers and merchants see.</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="area-slug">Slug</Label>
          <Input id="area-slug" value={slug} onChange={(e) => { setSlug(e.target.value); setSlugTouched(true) }} placeholder="nairobi" />
          <p className="text-xs text-muted-foreground">The /city/&lt;slug&gt; segment. Unique across all countries.</p>
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="area-tz">Timezone</Label>
          {timezones.length > 1 ? (
            <Select value={timezone} onValueChange={setTimezone}>
              <SelectTrigger id="area-tz"><SelectValue placeholder="Choose a timezone" /></SelectTrigger>
              <SelectContent>{timezones.map((tz) => <SelectItem key={tz} value={tz}>{tz}</SelectItem>)}</SelectContent>
            </Select>
          ) : (
            <Input id="area-tz" value={timezone} onChange={(e) => setTimezone(e.target.value)} placeholder="Africa/Nairobi" />
          )}
        </div>
        <div className="grid gap-1.5">
          <Label htmlFor="area-osm">Start from OpenStreetMap (optional)</Label>
          <div className="flex gap-2">
            <Input id="area-osm" value={osmQ} onChange={(e) => setOsmQ(e.target.value)} placeholder="Place name" />
            <Button type="button" variant="outline" onClick={searchOsm} disabled={searching || !countryId}>
              {searching ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}
            </Button>
          </div>
        </div>
        <p className="text-xs text-muted-foreground">
          {draft ? "Boundary drawn." : "No boundary yet. You can save a draft without one, but it cannot be authorized until it has one."}
          {" "}Areas may share an edge but never overlap, in any country.
        </p>
        <Button type="submit" disabled={saving || !countryId}>
          {saving && <Loader2 className="mr-2 h-4 w-4 animate-spin" />}Create draft
        </Button>
      </div>
      <div className="flex flex-col gap-2">
        <p className="text-sm text-muted-foreground">
          Draw the boundary with the polygon tool (top left): click each corner, then click the first corner to close it.
        </p>
        <DynamicAreaMap context={context} editing draft={pushed.geom} draftVersion={pushed.v} onDraftChange={setDraft}
          className="h-[560px]" />
      </div>
    </form>
  )
}
