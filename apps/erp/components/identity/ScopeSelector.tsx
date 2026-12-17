"use client"

import { useState, useEffect } from "react"
import { Plus, X } from "lucide-react"
import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import {
  Select,
  SelectContent,
  SelectItem,
  SelectTrigger,
  SelectValue,
} from "@/components/ui/select"
import { SearchableSelect } from "@/components/shared/SearchableSelect"
import type { Country, City, ScopeEntry, ScopeTier } from "@/types"

interface Props {
  isGlobalActor : boolean
  actorCountries: string[]
  value    : ScopeEntry[]
  onChange : (scopes: ScopeEntry[]) => void
  // Both call sites (CreateUserForm's card, the edit page's AssignmentForm)
  // already render their own "Geographic Scope" heading + explainer copy —
  // showing it a second time here just padded the component's height with
  // nothing new. Default true only for any other/future caller that embeds
  // this standalone.
  showHeader?: boolean
  /** The tiers the target's ROLE may hold (server: AdminRole.allowedScopes).
   *  Omitted = no role chosen yet, so nothing is offered. */
  allowedTiers?: ScopeTier[]
}

/**
 * ScopeSelector — assigns an admin's ONE geographic scope.
 *
 * An admin has exactly one scope: global, one country, or one city (the
 * backend refuses anything else — SINGLE_SCOPE_REQUIRED). The value stays an
 * array for the request contract, but it is never longer than one: there is
 * no "Add another", because two scopes used to be read as the union of both.
 *
 * Rules:
 *   - Super admin (isGlobalActor): can assign GLOBAL, COUNTRY, or CITY
 *   - Identity admin (country-scoped): can only assign COUNTRY or CITY
 *     within their own countries
 *
 * Countries and cities are fetched via /api/countries and /api/geography/cities (Go, ACTIVE only).
 * Used both during creation (CreateUserForm) and editing (AssignmentForm).
 */
export function ScopeSelector({ isGlobalActor, actorCountries, value, onChange, showHeader = true, allowedTiers }: Props) {
  // A tier is offered only if the role may hold it AND the actor may assign
  // it (never broader than the actor's own scope). The backend decides; this
  // only keeps impossible choices off the screen.
  const actorTiers: ScopeTier[] = isGlobalActor ? ["GLOBAL", "COUNTRY", "CITY"] : ["COUNTRY", "CITY"]
  const tiers = actorTiers.filter((t) => (allowedTiers ?? []).includes(t))
  const [countries, setCountries] = useState<Country[]>([])
  const [cities,    setCities]    = useState<Record<string, City[]>>({})

  useEffect(() => {
    // /api/countries proxies the paginated backend list ({ countries, total, ... }),
    // not a bare array — and pageSize defaults to 10 server-side, so request enough
    // to actually cover every country a scope picker needs to offer.
    fetch("/api/countries?pageSize=500&status=ACTIVE")
      .then((r) => r.json())
      .then((d) => {
        const all: Country[] = d.data?.countries ?? []
        // Country-scoped actor only sees their own countries
        setCountries(isGlobalActor ? all : all.filter((c) => actorCountries.includes(c.id)))
      })
      .catch(() => setCountries([]))
  }, [isGlobalActor, actorCountries.join(",")])

  async function fetchCities(countryId: string) {
    if (cities[countryId]) return
    // ACTIVE cities from the Go backend (geography slice 11): { items, total, ... },
    // by country id. A City here is only a locality; it grants nothing by itself.
    const res  = await fetch(`/api/geography/cities?countryId=${encodeURIComponent(countryId)}&pageSize=200&status=ACTIVE`)
    const data = await res.json()
    setCities((prev) => ({ ...prev, [countryId]: data.data?.items ?? [] }))
  }

  function addScope() {
    const first = tiers[0]
    if (!first) return
    onChange([first === "GLOBAL" ? { scopeType: "GLOBAL" } : { scopeType: first, countryId: isGlobalActor ? undefined : actorCountries[0] }])
    if (!isGlobalActor && actorCountries[0]) fetchCities(actorCountries[0])
  }

  function removeScope(index: number) {
    onChange(value.filter((_, i) => i !== index))
  }

  function updateScope(index: number, updates: Partial<ScopeEntry>) {
    onChange(value.map((s, i) => i === index ? { ...s, ...updates } : s))
  }

  return (
    <div className="space-y-2">
      {showHeader && (
        <>
          <Label>Geographic Scope</Label>
          <p className="text-xs text-muted-foreground">
            One scope per admin: global, one country, or one city.
            {!isGlobalActor && " You can only assign a scope within your own country."}
          </p>
        </>
      )}

      <div className="max-h-72 space-y-2 overflow-y-auto pr-1">
      {value.slice(0, 1).map((scope, index) => (
        <div
          key={index}
          className="flex flex-col gap-1.5 rounded-lg border border-border/60 p-2.5 sm:flex-row sm:items-start"
        >
          {/* Scope type */}
          <Select
            value={scope.scopeType}
            onValueChange={(v: "GLOBAL" | "COUNTRY" | "CITY") => {
              updateScope(index, { scopeType: v, countryId: undefined, cityId: undefined })
            }}
          >
            <SelectTrigger
              className="w-full sm:w-36"
              style={{ backgroundColor: "var(--input)", color: "var(--foreground)" }}
            >
              <SelectValue />
            </SelectTrigger>
            <SelectContent style={{ backgroundColor: "var(--popover)", color: "var(--popover-foreground)" }}>
              {tiers.includes("GLOBAL")  && <SelectItem value="GLOBAL">Global</SelectItem>}
              {tiers.includes("COUNTRY") && <SelectItem value="COUNTRY">Country</SelectItem>}
              {tiers.includes("CITY")    && <SelectItem value="CITY">City</SelectItem>}
            </SelectContent>
          </Select>

          {/* Country picker — searchable: this list is every country the actor
              can assign, up to 193 of them, which is unusable as a scroll. */}
          {(scope.scopeType === "COUNTRY" || scope.scopeType === "CITY") && (
            <div className="flex-1">
              <SearchableSelect
                options={countries.map((c) => ({ value: c.id, label: c.name }))}
                value={scope.countryId ?? ""}
                onChange={(v) => {
                  updateScope(index, { countryId: v, cityId: undefined })
                  fetchCities(v)
                }}
                placeholder="Select country…"
                searchPlaceholder="Search countries…"
                emptyLabel="No country found."
                className="rounded-md"
                aria-label="Country"
              />
            </div>
          )}

          {/* City picker — same treatment, since it sits in the same row and a
              large country's city list is just as long. */}
          {scope.scopeType === "CITY" && scope.countryId && (
            <div className="flex-1">
              <SearchableSelect
                options={(cities[scope.countryId] ?? []).map((c) => ({ value: c.id, label: c.name }))}
                value={scope.cityId ?? ""}
                onChange={(v) => updateScope(index, { cityId: v })}
                placeholder="Select city…"
                searchPlaceholder="Search cities…"
                emptyLabel="No city found."
                className="rounded-md"
                aria-label="City"
              />
            </div>
          )}

          <Button
            type="button"
            variant="ghost"
            size="icon"
            className="h-9 w-9 shrink-0 text-muted-foreground hover:text-destructive"
            onClick={() => removeScope(index)}
            aria-label="Remove scope"
          >
            <X className="h-4 w-4" />
          </Button>
        </div>
      ))}
      </div>

      {value.length === 0 && tiers.length === 0 && (
        <p className="text-xs text-muted-foreground">
          {allowedTiers ? "You cannot assign any scope this role may hold." : "Choose a role first — it decides which scopes are possible."}
        </p>
      )}

      {value.length === 0 && tiers.length > 0 && (
        <Button
          type="button"
          variant="outline"
          size="sm"
          onClick={addScope}
          className="gap-1.5"
        >
          <Plus className="h-3.5 w-3.5" />
          Set scope
        </Button>
      )}
    </div>
  )
}