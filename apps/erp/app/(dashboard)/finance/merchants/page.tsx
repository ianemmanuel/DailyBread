import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { LineChart, Wallet, TrendingUp, TrendingDown, ShieldAlert } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { getMockMerchantRevenue, getMockMerchantRevenueSeries } from "@/lib/mock/merchant-revenue"
import { formatCurrency } from "@/lib/mock/country-revenue"
import { RevenueAreaChart } from "@/components/countries/RevenueAreaChart"
import { RevenueCountrySelect } from "@/components/countries/RevenueCountrySelect"
import { MerchantRevenueLeaderboard, type MerchantRevenueEntry } from "@/components/merchants/MerchantRevenueLeaderboard"
import { AdminPermissions } from "@repo/types/admin-app"
import type { MerchantListResult } from "@/types"

export const metadata: Metadata = { title: "Merchant Revenue" }
export const revalidate = 300

const ACTIVE_MERCHANTS_PAGE_SIZE = 500

interface PageProps {
  searchParams: Promise<{ country?: string }>
}

/*
 * Moved from /merchants/revenue into the Finance domain (CLAUDE.md). Fixes a
 * real bug the old page had: a global admin with no country selected used
 * to rank merchants from every country in one flattened leaderboard — merchants
 * in different countries earn in different currencies at different price
 * levels, so that ranking was never meaningful. Now a leaderboard only
 * renders once a single country is in view (locked automatically for a
 * country-scoped admin, or explicitly picked by a global one); the
 * "all countries" view shows the trend/totals only, same reasoning as
 * /finance's country-ranking lists being hidden once one country is picked.
 */
export default async function FinanceMerchantsPage({ searchParams }: PageProps) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.FINANCE_REPORTS_READ)) redirect("/merchants")

  const { country: countryParam } = await searchParams
  const { countries: allCountries, showFilter } = await getFilterableCountries(session.scope.isGlobal)

  const ownCountry = !session.scope.isGlobal ? allCountries[0] : undefined
  const requested = session.scope.isGlobal && countryParam && countryParam !== "all"
    ? allCountries.find((c) => c.slug === countryParam)
    : undefined
  const selectedCountry = ownCountry ?? requested
  const selectedSlug = selectedCountry?.slug ?? "all"
  const scopeKey = selectedCountry?.slug ?? "all"
  const scopeLabel = selectedCountry?.name ?? "All countries"

  const countryQs = selectedCountry ? `&countrySlug=${selectedCountry.slug}` : ""
  const result = selectedCountry
    ? await adminFetch<MerchantListResult>(
        `/admin/v1/merchants/accounts?status=ACTIVE&pageSize=${ACTIVE_MERCHANTS_PAGE_SIZE}${countryQs}`,
        { next: { revalidate: 300, tags: ["merchant-accounts"] } },
      ).catch(() => null)
    : null
  const merchants = result?.accounts ?? []

  // STATIC — no Orders/Payments model exists yet, see lib/mock/merchant-revenue.ts.
  const series = getMockMerchantRevenueSeries(scopeKey, 12)
  const currentMonth = series[series.length - 1]?.value ?? 0
  const priorMonth = series[series.length - 2]?.value ?? 0
  const twelveMonthTotal = series.reduce((sum, p) => sum + p.value, 0)
  const deltaPct = priorMonth > 0 ? Math.round(((currentMonth - priorMonth) / priorMonth) * 1000) / 10 : 0
  const isPositive = deltaPct >= 0

  const ranked = merchants.map((v) => {
    const mock = getMockMerchantRevenue(v.id)
    return {
      id: v.id, name: v.legalBusinessName, subtitle: v.country?.name,
      value: mock.revenue, deltaPct: mock.deltaPct, href: `/merchants/accounts/${v.id}`,
    } satisfies MerchantRevenueEntry
  })
  const topMerchants = [...ranked].sort((a, b) => b.value - a.value).slice(0, 10)
  const needsAttention = ranked.filter((e) => e.deltaPct < 0).sort((a, b) => a.deltaPct - b.deltaPct).slice(0, 5)

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/finance">Back to Finance</BackButton>

      <div className="admin-card flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-4">
          <div className="icon-badge icon-badge-primary h-12 w-12">
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Merchant Revenue</h1>
            <p className="mt-0.5 text-sm text-muted-foreground">
              Merchant performance — {scopeLabel}. Illustrative figures, see note below the chart.
            </p>
          </div>
        </div>
        {showFilter && (
          <RevenueCountrySelect
            options={allCountries.map((c) => ({ slug: c.slug, name: c.name }))}
            selected={selectedSlug}
            locked={false}
          />
        )}
      </div>

      <div className="grid gap-3 sm:grid-cols-3">
        <div className="stat-card">
          <div className="icon-badge icon-badge-primary h-12 w-12">
            <Wallet className="h-5 w-5" />
          </div>
          <div>
            <p className="stat-card-value">{formatCurrency(currentMonth, selectedCountry?.currency)}</p>
            <p className="stat-card-label">This Month</p>
          </div>
        </div>
        <div className="stat-card">
          <div className="icon-badge icon-badge-info h-12 w-12">
            <LineChart className="h-5 w-5" />
          </div>
          <div>
            <p className="stat-card-value">{formatCurrency(twelveMonthTotal, selectedCountry?.currency)}</p>
            <p className="stat-card-label">12-Month Total</p>
          </div>
        </div>
        <div className="stat-card">
          <div className={`icon-badge h-12 w-12 ${isPositive ? "icon-badge-success" : "icon-badge-danger"}`}>
            {isPositive ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
          </div>
          <div>
            <p className="stat-card-value">{isPositive ? "+" : ""}{deltaPct}%</p>
            <p className="stat-card-label">vs Prior Month</p>
          </div>
        </div>
      </div>

      <RevenueAreaChart data={series} label={scopeLabel} />

      {selectedCountry ? (
        <div className="grid gap-4 lg:grid-cols-2">
          <MerchantRevenueLeaderboard
            title="Top Merchants by Revenue"
            description="Highest-earning merchants, across all their outlets."
            icon={TrendingUp}
            badgeClass="icon-badge-success"
            entries={topMerchants}
            emptyTitle="No active merchants"
            emptyDescription="Revenue only tracks merchants that are currently active."
            currencyCode={selectedCountry.currency}
          />
          <MerchantRevenueLeaderboard
            title="Needs Attention"
            description="Active merchants trending down quarter-over-quarter."
            icon={TrendingDown}
            badgeClass="icon-badge-danger"
            entries={needsAttention}
            emptyTitle="No merchants in the red"
            emptyDescription="Every active merchant grew (or held flat) last quarter."
            currencyCode={selectedCountry.currency}
          />
        </div>
      ) : (
        <div className="admin-card flex items-start gap-3">
          <ShieldAlert className="mt-0.5 h-4 w-4 shrink-0 text-muted-foreground" />
          <p className="text-sm text-muted-foreground">
            Select a country above to see its merchant leaderboard — merchants in different countries earn in different
            currencies and price levels, so ranking them against each other wouldn&apos;t be meaningful.
          </p>
        </div>
      )}
    </div>
  )
}
