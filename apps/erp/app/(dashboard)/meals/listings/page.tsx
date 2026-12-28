import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { Store, ChevronRight, ImageOff, Layers, CircleSlash, ShieldAlert, EyeOff } from "lucide-react"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import {
  merchantStateOf, platformStatesOf, MERCHANT_STATE_OPTIONS, CONTROL_FILTER_OPTIONS,
} from "@/components/merchants/listings/listing-labels"
import { priceRuleText } from "@/components/meals/catalogue-words"
import { AdminPermissions } from "@repo/types/admin-app"
import { formatMenuPrice, type AdminOfferingList } from "@/types"

export const metadata: Metadata = { title: "Listings" }

const PAGE_SIZE = 20

interface PageProps {
  searchParams: Promise<{
    page?: string; search?: string; country?: string; merchantState?: string; control?: string
    merchant?: string; merchantName?: string; outlet?: string; outletName?: string
  }>
}

/**
 * Every item at every outlet in the admin's scope — "what is on sale where".
 *
 * Read-only browsing: the row says what the listing is and who sells it, and
 * opens the details page, which is where anything is decided.
 */
export default async function MealListingsPage({ searchParams }: PageProps) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")

  const params      = await searchParams
  const page        = params.page ?? "1"
  const search      = params.search ?? ""
  const country     = params.country ?? ""
  const merchantState = params.merchantState ?? ""
  const control     = params.control ?? ""
  const merchant      = params.merchant ?? ""
  const merchantName  = params.merchantName ?? ""
  const outlet      = params.outlet ?? ""
  const outletName  = params.outletName ?? ""

  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)

  const qs = new URLSearchParams({ page, pageSize: String(PAGE_SIZE) })
  if (search)      qs.set("search", search)
  if (country)     qs.set("country", country)
  // "every" is the filter bar's word for the backend's "all": the bar treats
  // "all" as no selection, and no selection means current listings only.
  if (merchantState) qs.set("merchantState", merchantState === "every" ? "all" : merchantState)
  if (control)     qs.set("control", control)
  if (merchant)      qs.set("merchant", merchant)
  if (outlet)      qs.set("outlet", outlet)

  // Uncached: this is where an operator checks the current state of a listing
  // they may have just acted on.
  const result = await adminFetch<AdminOfferingList>(`/admin/v1/catalogue/offerings?${qs}`, {
    cache: "no-store",
  }).catch(() => null)

  const counts = result?.counts ?? { current: 0, unavailable: 0, hidden: 0, suspended: 0 }
  const statCards = [
    { label: "Current listings", value: counts.current,     icon: Layers,      badgeClass: "icon-badge-primary" },
    { label: "Sold out",        value: counts.unavailable, icon: CircleSlash, badgeClass: "icon-badge-warning" },
    { label: "Hidden",           value: counts.hidden,      icon: EyeOff,      badgeClass: "icon-badge-warning" },
    { label: "Suspended",        value: counts.suspended,   icon: ShieldAlert, badgeClass: "icon-badge-danger" },
  ]
  const filtered = !!(search || merchantState || control || merchant || outlet)

  return (
    <div className="page-content animate-slide-up">
      <div>
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/meals" className="hover:text-foreground transition-colors">Meals</Link>
          <span>/</span>
          <span className="text-foreground">Listings</span>
        </nav>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="icon-badge icon-badge-primary h-10 w-10">
              <Store className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Listings</h1>
              <p className="text-sm text-muted-foreground">
                Each item at each outlet that sells it. Content belongs to the merchant; the platform can hide or
                suspend a listing without changing it.
              </p>
            </div>
          </div>
        </div>
      </div>

      {(merchant || outlet) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
          <span className="text-foreground">
            {outlet ? (
              <>Showing listings at <span className="font-medium">{outletName || "this outlet"}</span> only.</>
            ) : (
              <>Showing listings from <span className="font-medium">{merchantName || "this merchant"}</span> only.</>
            )}
          </span>
          <Link href="/meals/listings" className="view-all-link text-xs">Clear filter</Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
        {statCards.map(({ label, value, icon: Icon, badgeClass }) => (
          <div key={label} className="stat-card">
            <div className={`icon-badge h-12 w-12 ${badgeClass}`}>
              <Icon className="h-5 w-5" />
            </div>
            <div>
              <p className="stat-card-value">{value}</p>
              <p className="stat-card-label">{label}</p>
            </div>
          </div>
        ))}
      </div>

      <TableFilterBar
        searchPlaceholder="Search item, outlet or merchant…"
        defaultSearch={search}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: country } : {})}
        extraFilters={[
          {
            name: "merchantState", label: "Merchant state", allLabel: "Current listings", icon: "status",
            options: MERCHANT_STATE_OPTIONS, defaultValue: merchantState,
          },
          {
            name: "control", label: "Platform", allLabel: "Any platform state", icon: "filter",
            options: CONTROL_FILTER_OPTIONS, defaultValue: control,
          },
        ]}
      />

      {!result ? (
        <div className="admin-card text-sm text-destructive">
          Couldn&apos;t load listings. Reload the page, or check that your admin account still has access to this
          section.
        </div>
      ) : result.offerings.length === 0 ? (
        <EmptyState
          icon={Store}
          title={counts.current === 0 && !filtered ? "No listings in your scope yet" : "No listings match these filters"}
          description={
            counts.current === 0 && !filtered
              ? "Listings appear here once a merchant in your area adds an item to one of their outlets."
              : `Your scope has ${counts.current} current ${counts.current === 1 ? "listing" : "listings"}. Clear the search or filters to see them.`
          }
          {...(filtered ? { actionLabel: "Clear filters", actionHref: "/meals/listings" } : {})}
        />
      ) : (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead className="text-xs uppercase tracking-wide">Item</TableHead>
                  <TableHead className="text-xs uppercase tracking-wide">Outlet</TableHead>
                  <TableHead className="hidden text-xs uppercase tracking-wide lg:table-cell">Location</TableHead>
                  <TableHead className="hidden text-xs uppercase tracking-wide md:table-cell">Price</TableHead>
                  <TableHead className="text-xs uppercase tracking-wide">Merchant</TableHead>
                  <TableHead className="text-xs uppercase tracking-wide">Platform</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wide"><span className="sr-only">Open</span></TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.offerings.map((l) => {
                  const merchantState   = merchantStateOf(l)
                  const platformStates = platformStatesOf(l)
                  return (
                    <TableRow key={l.id} className="hover:bg-muted/10">
                      <TableCell className="font-medium text-foreground">
                        <div className="flex items-center gap-3">
                          <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                            {l.item.mainImageUrl ? (
                              // eslint-disable-next-line @next/next/no-img-element -- public derivative, already sized
                              <img src={l.item.mainImageUrl} alt="" className="h-full w-full object-cover" />
                            ) : (
                              <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                                <ImageOff className="h-3.5 w-3.5" />
                              </div>
                            )}
                          </div>
                          <Link href={`/meals/listings/${l.id}`} className="min-w-0 truncate hover:text-primary hover:underline">
                            {l.item.name}
                          </Link>
                        </div>
                      </TableCell>
                      <TableCell className="text-sm">
                        <p className="text-foreground">{l.outlet.name}</p>
                        <p className="truncate text-xs text-muted-foreground">
                          by {l.merchant.displayName ?? l.merchant.legalBusinessName}
                        </p>
                      </TableCell>
                      <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                        {l.outlet.cityName ?? "—"}, {l.country.name}
                      </TableCell>
                      <TableCell className="hidden text-sm tabular-nums text-foreground md:table-cell">
                        {formatMenuPrice(l.listPriceMinor, l.currency)}
                        {l.price.mode !== "INHERITED" && (
                          <span className="ml-1 text-xs text-muted-foreground" title={priceRuleText(l.price, l.currency) ?? undefined}>(outlet price)</span>
                        )}
                      </TableCell>
                      <TableCell><span className={merchantState.badge}>{merchantState.label}</span></TableCell>
                      <TableCell>
                        <div className="flex flex-wrap gap-1">
                          {platformStates.map((p) => <span key={p.label} className={p.badge}>{p.label}</span>)}
                        </div>
                      </TableCell>
                      <TableCell className="text-right">
                        <Link
                          href={`/meals/listings/${l.id}`}
                          className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-primary/40 hover:text-primary"
                        >
                          See more
                          <ChevronRight className="h-3.5 w-3.5" />
                        </Link>
                      </TableCell>
                    </TableRow>
                  )
                })}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {result && (
        <TablePagination
          total={result.total}
          page={result.page}
          totalPages={result.totalPages}
          basePath="/meals/listings"
          params={{
            ...(search ? { search } : {}), ...(country ? { country } : {}),
            ...(merchantState ? { merchantState } : {}), ...(control ? { control } : {}),
            ...(merchant ? { merchant, ...(merchantName ? { merchantName } : {}) } : {}),
            ...(outlet ? { outlet, ...(outletName ? { outletName } : {}) } : {}),
          }}
          itemLabel="listings"
        />
      )}
    </div>
  )
}
