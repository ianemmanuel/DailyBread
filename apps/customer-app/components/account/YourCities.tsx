"use client"

import * as React from "react"
import Link from "next/link"
import { useRouter } from "next/navigation"
import { ArrowRight, Loader2, Star, X } from "lucide-react"
import type { CustomerMarket } from "@repo/types/customer-app"

import { Button } from "@/components/ui/button"
import { customerErrorMessage } from "@/lib/api/error-copy"
import { makeDefaultCity, removeCity } from "@/lib/market/actions"

/*
 * "Your cities" on the account page: the ones the customer chose, and the ones they
 * have an address in. It is the one place a city is taken back, and where the DEFAULT
 * market ("city" in the copy) is chosen explicitly. It is where signing in lands.
 * Each entry is a market (MarketplaceArea): its slug is the `/city/[slug]`
 * segment and what "Make default city" records.
 *
 * A city with addresses in it cannot be removed, so it says why instead of offering.
 *
 * Without an explicit choice the backend falls back to the city selected most
 * recently, so this is a preference, not a setup step; the list says which
 * city is the default either way.
 */
export function YourCities({ markets }: { markets: CustomerMarket[] }) {
  const router = useRouter()
  const [busy, setBusy] = React.useState<{ slug: string; action: "default" | "remove" } | null>(null)
  const [error, setError] = React.useState<string | null>(null)

  async function run(slug: string, action: "default" | "remove") {
    setBusy({ slug, action })
    setError(null)
    try {
      await (action === "default" ? makeDefaultCity(slug) : removeCity(slug))
      router.refresh()
    } catch (err) {
      setError(customerErrorMessage(err, action === "default"
        ? "We couldn't change your default city."
        : "We couldn't remove that city."))
      /* Refused for what changed elsewhere, such as an address saved there: show it. */
      router.refresh()
    } finally {
      setBusy(null)
    }
  }

  return (
    <div className="space-y-3">
      <ul className="grid grid-cols-1 gap-3 sm:grid-cols-2 lg:grid-cols-3">
        {markets.map((market) => (
          <li key={market.marketplaceAreaId} className="surface flex flex-col gap-3 p-4">
            <div className="flex items-start justify-between gap-3">
              <div className="min-w-0">
                <p className="truncate font-display text-lg font-semibold text-foreground">{market.name}</p>
                <p className="text-xs text-muted-foreground">
                  {market.addressCount === 0
                    ? "No saved address yet"
                    : `${market.addressCount} saved ${market.addressCount === 1 ? "address" : "addresses"}`}
                </p>
              </div>
              {market.isDefault && (
                <span className="inline-flex shrink-0 items-center gap-1 rounded-full bg-primary-subtle px-2.5 py-1 text-xs font-semibold text-primary-subtle-fg">
                  <Star aria-hidden className="size-3" />
                  Default city
                </span>
              )}
            </div>
            <div className="mt-auto flex flex-wrap gap-2">
              <Button asChild size="sm" className="rounded-full">
                <Link href={`/city/${market.slug}`}>
                  Open
                  <ArrowRight aria-hidden className="size-3.5" />
                </Link>
              </Button>
              {!market.isDefault && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  disabled={busy !== null}
                  onClick={() => run(market.slug, "default")}
                  className="rounded-full"
                >
                  {busy?.slug === market.slug && busy.action === "default"
                    ? <Loader2 aria-hidden className="size-3.5 animate-spin" />
                    : <Star aria-hidden className="size-3.5" />}
                  Make default city
                </Button>
              )}
              {market.addressCount === 0 && (
                <Button
                  type="button"
                  size="sm"
                  variant="ghost"
                  aria-label={`Remove ${market.name} from your cities`}
                  disabled={busy !== null}
                  onClick={() => run(market.slug, "remove")}
                  className="rounded-full text-muted-foreground"
                >
                  {busy?.slug === market.slug && busy.action === "remove"
                    ? <Loader2 aria-hidden className="size-3.5 animate-spin" />
                    : <X aria-hidden className="size-3.5" />}
                  Remove
                </Button>
              )}
            </div>
            {market.addressCount > 0 && (
              <p className="text-xs text-muted-foreground">
                To remove this city, first{" "}
                <Link href="/account/addresses" className="text-primary-text underline underline-offset-2">
                  remove the {market.addressCount === 1 ? "address" : "addresses"} saved in it
                </Link>.
              </p>
            )}
          </li>
        ))}
      </ul>
      {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
    </div>
  )
}
