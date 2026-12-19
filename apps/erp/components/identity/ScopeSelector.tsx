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
import type { Country, ScopeMarket, ScopeEntry, ScopeTier } from "@/types"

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
 * An admin has exactly one scope: global, one country, or one market (a
 * Geography marketplace area; the backend refuses anything else —
 * SINGLE_SCOPE_REQUIRED). A City is never a scope. The value stays an
 * array for the request contract, but it is never longer than one: there is
 * no "Add another", because two scopes used to be read as the union of both.
 *
 * Rules:
 *   - Super admin (isGlobalActor): can assign GLOBAL, COUNTRY, or MARKET
 *   - Identity admin (country-scoped): can only assign COUNTRY or MARKET
 *     within their own countries
 *
 * Countries come from /api/countries; markets from
 * /api/geography/marketplace-areas (Go, AUTHORIZED only — the backend refuses
 * a draft or retired area, and revalidates it on every request).
 * Used both during creation (CreateUserForm) and editing (AssignmentForm).
 */
export function ScopeSelector({ isGlobalActor, actorCountries, value, onChange, showHeader = true, allowedTiers }: Props) {
  // A tier is offered only if the role may hold it AND the actor may assign
  // it (never broader than the actor's own scope). The backend decides; this
  // only keeps impossible choices off the screen.
  const actorTiers: ScopeTier[] = isGlobalActor ? ["GLOBAL", "COUNTRY", "MARKET"] : ["COUNTRY", "MARKET"]
  const tiers = actorTiers.filter((t) => (allowedTiers ?? []).includes(t))
  const [countries, setCountries] = useState<Country[]>([])
  const [markets,   setMarkets]   = useState<Record<string, ScopeMarket[]>>({})
  // Countries whose market list failed to load: shown as a failure, never as
  // "no markets" (a failed read must not look like an empty one).
  const [marketsFailed, setMarketsFailed] = useState<Record<string, boolean>>({})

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

  async function fetchMarkets(countryId: string) {
    if (markets[countryId]) return
    // AUTHORIZED marketplace areas from the Go backend: { items, total }, by
    // country id. A failed read offers nothing rather than guessing.
    try {
      const res  = await fetch(`/api/geography/marketplace-areas?countryId=${encodeURIComponent(countryId)}&state=authorized`)
      const data = await res.json()
      if (!res.ok) throw new Error("markets")
      const items: ScopeMarket[] = (data.data?.items ?? []).map((a: ScopeMarket) => ({ id: a.id, name: a.name, countryId: a.countryId }))
      setMarkets((prev) => ({ ...prev, [countryId]: items }))
      setMarketsFailed((prev) => ({ ...prev, [countryId]: false }))
    } catch {
      // Not cached: choosing the country again retries.
      setMarketsFailed((prev) => ({ ...prev, [countryId]: true }))
    }
  }

  // An existing MARKET scope (the edit form) arrives with its country already
  // chosen: load that country's markets so the current market is shown.
  const marketCountry = value[0]?.scopeType === "MARKET" ? value[0].countryId : undefined
  useEffect(() => {
    if (marketCountry) void fetchMarkets(marketCountry)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [marketCountry])

  function addScope() {
    const first = tiers[0]
    if (!first) return
    onChange([first === "GLOBAL" ? { scopeType: "GLOBAL" } : { scopeType: first, countryId: isGlobalActor ? undefined : actorCountries[0] }])
    if (!isGlobalActor && actorCountries[0]) fetchMarkets(actorCountries[0])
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
            One scope per admin: global, one country, or one market.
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
            onValueChange={(v: ScopeTier) => {
              updateScope(index, { scopeType: v, countryId: undefined, marketplaceAreaId: undefined })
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
              {tiers.includes("MARKET")  && <SelectItem value="MARKET">Market</SelectItem>}
            </SelectContent>
          </Select>

          {/* Country picker — searchable: this list is every country the actor
              can assign, up to 193 of them, which is unusable as a scroll. */}
          {(scope.scopeType === "COUNTRY" || scope.scopeType === "MARKET") && (
            <div className="flex-1">
              <SearchableSelect
                options={countries.map((c) => ({ value: c.id, label: c.name }))}
                value={scope.countryId ?? ""}
                onChange={(v) => {
                  updateScope(index, { countryId: v, marketplaceAreaId: undefined })
                  fetchMarkets(v)
                }}
                placeholder="Select country…"
                searchPlaceholder="Search countries…"
                emptyLabel="No country found."
                className="rounded-md"
                aria-label="Country"
              />
            </div>
          )}

          {/* Market picker — the country's authorized marketplace areas. */}
          {scope.scopeType === "MARKET" && scope.countryId && (
            <div className="flex-1">
              <SearchableSelect
                options={(markets[scope.countryId] ?? []).map((m) => ({ value: m.id, label: m.name }))}
                value={scope.marketplaceAreaId ?? ""}
                onChange={(v) => updateScope(index, { marketplaceAreaId: v })}
                placeholder="Select market…"
                searchPlaceholder="Search markets…"
                emptyLabel={marketsFailed[scope.countryId] ? "Markets could not be loaded. Try again." : "No authorized market found."}
                className="rounded-md"
                aria-label="Market"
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