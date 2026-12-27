import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { WheatOff } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getScopeTier, isCountryWideTier } from "@/lib/auth/scope-tier"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { AdminPermissions } from "@repo/types/admin-app"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { CountryAllergensPanel } from "@/components/food-tags/CountryAllergensPanel"
import { PlatformList } from "@/components/food-tags/PlatformList"
import type { CountryAllergens, PlatformEntry } from "@/types"

export const metadata: Metadata = { title: "Allergens" }

/** The platform's allergens, and which of them each country's law asks for. */
export default async function AllergensPage({ searchParams }: { searchParams: Promise<{ country?: string }> }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_FOOD_TAGS_READ)) redirect("/overview")

  const { country: slug } = await searchParams
  // A market admin has no country list: the law is a country's.
  const countryWide = isCountryWideTier(getScopeTier(session))
  const { countries } = countryWide ? await getFilterableCountries(session.scope.isGlobal) : { countries: [] }
  const country = countries.find((c) => c.slug === slug) ?? countries[0]

  const [list, own] = await Promise.all([
    adminFetch<{ allergens: PlatformEntry[]; canManage: boolean }>("/admin/v1/catalogue/allergens", { cache: "no-store" }).catch(() => null),
    country ? adminFetch<CountryAllergens>(`/admin/v1/catalogue/countries/${country.id}/allergens`, { cache: "no-store" }).catch(() => null) : null,
  ])

  return (
    <div className="flex flex-col gap-8">
      <PageHeader icon={WheatOff} title="Allergens" description="What merchants declare on their items, and which of them each country's law asks for." />

      {countryWide && (
        <div className="space-y-3">
          {countries.length > 1 && (
            <nav aria-label="Country" className="flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1">
              {countries.map((c) => (
                <Link
                  key={c.id} href={`/food-tags/allergens?country=${c.slug}`} aria-current={c.id === country?.id ? "page" : undefined}
                  className={`rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                    c.id === country?.id ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"}`}
                >
                  {c.name}
                </Link>
              ))}
            </nav>
          )}
          {own && list ? (
            // Keyed on the list: after a save, the choices start from what the server holds.
            <CountryAllergensPanel key={`${own.country.id}:${own.allergens.map((a) => a.id).join()}`} data={own} platform={list.allergens} />
          ) : (
            <div className="admin-card text-sm text-destructive">Couldn&apos;t load a country&apos;s allergens. Reload the page to try again.</div>
          )}
        </div>
      )}

      {list
        ? <PlatformList kind="allergens" entries={list.allergens} canManage={list.canManage} />
        : <div className="admin-card text-sm text-destructive">Couldn&apos;t load the platform&apos;s allergens. Reload the page to try again.</div>}
    </div>
  )
}
