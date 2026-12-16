"use client"

import { useCallback, useEffect, useRef, useState } from "react"
import { AlertCircle, Loader2 } from "lucide-react"
import type { HeroPromotionScope } from "@repo/types/admin-app"

import { Button } from "@/components/ui/button"
import { Label } from "@/components/ui/label"
import { SearchableSelect } from "@/components/shared/SearchableSelect"
import type { ScopeTier } from "@/lib/auth/scope-tier"
import { defaultReachFor, reachesFor } from "@/lib/marketing/reaches"

/*
 * WHERE A HERO PROMOTION APPLIES — reach, then place.
 *
 * ── What a promotion IS ─────────────────────────────────────────────────────
 *
 * Always the PLATFORM talking, at every scope: a seasonal message, a
 * new-market announcement, an anniversary. Never a merchant, a meal or a meal
 * plan — that is a separate system and is not modelled anywhere. So the only
 * question this component asks is WHERE, never WHAT ABOUT.
 *
 * ── The reaches this admin may choose ───────────────────────────────────────
 *
 * Offered by TIER, not by permission: :manage says you may author promotions,
 * the tier says how far yours may reach. A country lead publishing globally
 * would be speaking for every market, so the option is simply absent rather
 * than present-and-rejected. The server enforces the same rule in
 * assertPromotionScope — this only stops an admin filling in a form that was
 * always going to 403.
 *
 * Whether an EXISTING promotion may be edited is a different question, and the
 * server answers that one: `HeroPromotion.canManage`. It is not re-derived
 * here, because two implementations of one authorization rule always drift.
 *
 * A CITY-tier admin is offered no reach at all: an admin's city scope names a
 * City, which is not a market, so market promotions wait for market scopes
 * (geography slice 13) and the server refuses them (lib/scope.ts).
 *
 * ── Picking a place ─────────────────────────────────────────────────────────
 *
 * A market (a Geography MarketplaceArea, listed to customers) is chosen
 * through its COUNTRY, always: a flat list mixing Nairobi and Sydney has
 * nothing in it to tell an admin which market they are about to merchandise.
 * The list is the backend's (Geography's listed markets this admin may use),
 * so it never offers a market the save would refuse. When the admin's scope
 * contains exactly one country there is nothing to choose, so it is shown as a
 * fact instead of a dropdown and its markets load immediately.
 */

export interface PlaceOption {
  id: string
  name: string
  slug: string
}

const REACH_LABEL: Record<HeroPromotionScope, string> = {
  GLOBAL : "Global — the platform itself, everywhere",
  COUNTRY: "Country — every market in one country",
  MARKET : "Market — one market only",
}

export { defaultReachFor }

type MarketState = "idle" | "loading" | "ready" | "error"

export function HeroPromotionPlacement({
  tier,
  countries,
  scope,
  onScopeChange,
  countryRef,
  onCountryChange,
  marketRef,
  onMarketChange,
}: {
  tier     : ScopeTier
  countries: PlaceOption[]
  scope    : HeroPromotionScope
  onScopeChange: (scope: HeroPromotionScope) => void
  /** Slug. Carries the chosen country for a COUNTRY reach, and the market's
   *  country for a MARKET one — the form only submits the former. */
  countryRef     : string
  onCountryChange: (slug: string) => void
  /** The market's slug. */
  marketRef      : string
  onMarketChange : (slug: string) => void
}) {
  const reaches      = reachesFor(tier)
  const onlyCountry  = countries.length === 1 ? countries[0]! : null
  const needsCountry = scope === "COUNTRY" || scope === "MARKET"

  const [markets, setMarkets]         = useState<PlaceOption[]>([])
  const [marketState, setMarketState] = useState<MarketState>("idle")

  /* Which country the in-flight request is for. A slow response for a country
   * the admin has already moved away from must not land in the list. */
  const inFlight = useRef<string | null>(null)

  const loadMarkets = useCallback(async (slug: string) => {
    inFlight.current = slug
    setMarketState("loading")
    try {
      /* Unpaged: the backend returns every listed market of the country. */
      const res = await fetch(
        `/api/marketing/hero-promotions/markets?countryRef=${encodeURIComponent(slug)}`,
      )
      const body = await res.json()
      if (inFlight.current !== slug) return
      if (!res.ok) throw new Error(body?.message ?? "Could not load markets")
      setMarkets(body.data?.markets ?? [])
      setMarketState("ready")
    } catch {
      if (inFlight.current !== slug) return
      /* Distinguished from "this country has no markets" on purpose — an
       * empty dropdown is how a failed load (Geography unavailable included)
       * gets mistaken for an empty country. */
      setMarkets([])
      setMarketState("error")
    }
  }, [])

  /* One country in scope means there is nothing to choose: adopt it and, for a
   * market promotion, start loading its markets without waiting for a click. */
  useEffect(() => {
    if (onlyCountry && needsCountry && countryRef !== onlyCountry.slug) {
      onCountryChange(onlyCountry.slug)
    }
  }, [onlyCountry, needsCountry, countryRef, onCountryChange])

  useEffect(() => {
    if (scope !== "MARKET" || !countryRef) return
    void loadMarkets(countryRef)
  }, [scope, countryRef, loadMarkets])

  return (
    <section className="admin-card space-y-4">
      <h2 className="text-sm font-semibold">Where it applies</h2>

      <div className="grid gap-4 sm:grid-cols-2">
        <div className="space-y-1.5">
          <Label htmlFor="scope">Reach</Label>
          <select
            id="scope"
            value={scope}
            onChange={(e) => {
              const next = e.target.value as HeroPromotionScope
              onScopeChange(next)
              /* The market never survives a reach change — carrying one into a
               * country promotion is how a promotion ends up aimed somewhere
               * nobody chose. The COUNTRY does survive a market→country switch,
               * because re-picking it would be busywork; only GLOBAL, which
               * may name nowhere at all, clears it. */
              onMarketChange("")
              if (next === "GLOBAL") onCountryChange("")
            }}
            className="h-9 w-full rounded-md border border-input bg-background px-3 text-sm"
          >
            {reaches.map((reach) => (
              <option key={reach} value={reach}>
                {REACH_LABEL[reach]}
              </option>
            ))}
          </select>

        </div>

        {/* Country — for a country promotion it IS the target; for a market
            one it is how the market list gets narrowed. */}
        {needsCountry && (
          <div className="space-y-1.5">
            <Label htmlFor="countryRef">Country</Label>
            {onlyCountry ? (
              <p className="flex h-9 items-center rounded-md border border-border/60 bg-muted/40 px-3 text-sm">
                {onlyCountry.name}
                <span className="ml-2 text-xs text-muted-foreground">your scope</span>
              </p>
            ) : (
              <SearchableSelect
                id="countryRef"
                options={countries.map((c) => ({ value: c.slug, label: c.name }))}
                value={countryRef}
                onChange={(slug) => {
                  onCountryChange(slug)
                  onMarketChange("")
                }}
                placeholder="Choose a country…"
                searchPlaceholder="Search countries…"
                emptyLabel="No country found."
                aria-label="Country"
              />
            )}
          </div>
        )}
      </div>

      {/* Market — only once a country is settled, so the list is always one
          country's worth of names. */}
      {scope === "MARKET" && (
        <div className="space-y-1.5 sm:max-w-sm">
          <Label htmlFor="marketRef">Market</Label>

          {!countryRef ? (
            <p className="text-sm text-muted-foreground">Choose a country first.</p>
          ) : marketState === "loading" ? (
            <p className="flex items-center gap-2 text-sm text-muted-foreground">
              <Loader2 className="size-4 animate-spin" />
              Loading markets…
            </p>
          ) : marketState === "error" ? (
            <div className="flex items-center gap-2 text-sm text-destructive">
              <AlertCircle className="size-4 shrink-0" />
              <span>Could not load markets.</span>
              <Button
                type="button"
                variant="ghost"
                size="sm"
                onClick={() => void loadMarkets(countryRef)}
              >
                Retry
              </Button>
            </div>
          ) : markets.length === 0 ? (
            <p className="text-sm text-muted-foreground">
              This country has no markets open to customers yet.
            </p>
          ) : (
            <SearchableSelect
              id="marketRef"
              options={markets.map((m) => ({ value: m.slug, label: m.name }))}
              value={marketRef}
              onChange={onMarketChange}
              placeholder="Choose a market…"
              searchPlaceholder="Search markets…"
              emptyLabel="No market found."
              aria-label="Market"
            />
          )}
        </div>
      )}

      <p className="text-xs text-muted-foreground">
        A visitor sees the most specific promotion that applies to them: their
        market first, then their country, then the global default — so a global
        promotion is what someone sees before they have told us where they are.
      </p>
    </section>
  )
}
