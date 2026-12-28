import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { UtensilsCrossed, Flag, Undo2, ShieldAlert, Ban, FileDown, ChevronRight, ImageOff } from "lucide-react"
import {
  Table, TableBody, TableCell, TableHead, TableHeader, TableRow,
} from "@/components/ui/table"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { AdminPermissions } from "@repo/types/admin-app"
import { ITEM_FLAG, MENU_STATUS, REVIEW_BADGE, REVIEW_LABEL, REVIEW_TABS } from "@/components/meals/catalogue-words"
import { formatMenuPrice, type AdminItemList } from "@/types"

export const metadata: Metadata = { title: "Items" }

const PAGE_SIZE = 10

interface PageProps {
  searchParams: Promise<{
    page?: string; search?: string; country?: string; status?: string
    adminStatus?: string; merchant?: string; merchantName?: string
    outlet?: string; outletName?: string; flagReason?: string; menuStatus?: string
  }>
}

const MENU_STATUS_OPTIONS = Object.entries(MENU_STATUS).map(([value, { label }]) => ({ value, label }))

const ADMIN_STATUS_OPTIONS = [
  { value: "ACTIVE",    label: "Active" },
  { value: "SUSPENDED", label: "Suspended" },
  { value: "BANNED",    label: "Banned" },
]

const ADMIN_BADGE: Record<string, string> = {
  ACTIVE: "badge-success", SUSPENDED: "badge-warning", BANNED: "badge-danger",
}
const FLAG_REASON_OPTIONS = Object.entries(ITEM_FLAG).map(([value, { short }]) => ({ value, label: short }))

export default async function ItemsPage({ searchParams }: PageProps) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")

  const params      = await searchParams
  const page        = params.page   ?? "1"
  const search      = params.search ?? ""
  const country     = params.country ?? ""
  const merchant      = params.merchant ?? ""
  const merchantName  = params.merchantName ?? ""
  const outlet      = params.outlet ?? ""
  const outletName  = params.outletName ?? ""
  const flagReason  = params.flagReason ?? ""
  const adminStatus = params.adminStatus ?? ""
  // The merchant's own status. `status` is the review tab's.
  const menuStatus  = params.menuStatus ?? ""
  // Drilling into one merchant or outlet is a "show me everything" view, not a
  // triage queue, so it defaults to All rather than rendering empty.
  const statusTab   = params.status ?? (merchant || outlet ? "all" : "FLAGGED")
  const status      = statusTab === "all" ? "" : statusTab

  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)

  const qsParams: Record<string, string> = { page, pageSize: String(PAGE_SIZE) }
  if (search)      qsParams.search       = search
  if (country)     qsParams.country      = country
  if (status)      qsParams.reviewStatus = status
  if (adminStatus) qsParams.adminStatus  = adminStatus
  if (menuStatus)  qsParams.status       = menuStatus
  if (merchant)      qsParams.merchant       = merchant
  if (outlet)      qsParams.outlet       = outlet
  if (flagReason)  qsParams.flagReason   = flagReason
  const qs = new URLSearchParams(qsParams)

  const tabHref = (value: string) => {
    const qp = new URLSearchParams()
    if (search)      qp.set("search", search)
    if (country)     qp.set("country", country)
    if (adminStatus) qp.set("adminStatus", adminStatus)
    if (menuStatus)  qp.set("menuStatus", menuStatus)
    if (merchant)      { qp.set("merchant", merchant); if (merchantName) qp.set("merchantName", merchantName) }
    if (outlet)      { qp.set("outlet", outlet); if (outletName) qp.set("outletName", outletName) }
    if (flagReason)  qp.set("flagReason", flagReason)
    qp.set("status", value)
    return `/meals/dishes?${qp}`
  }

  // Uncached: after a decision the queue must show what is left.
  const result = await adminFetch<AdminItemList>(`/admin/v1/catalogue/items?${qs}`, { cache: "no-store" }).catch(() => null)

  const counts = result?.counts ?? { flagged: 0, rejected: 0, suspended: 0, banned: 0 }
  const anyNeedsAttention = counts.flagged + counts.rejected + counts.suspended + counts.banned > 0

  const statCards = [
    { label: "Flagged",   value: counts.flagged,   icon: Flag,        badgeClass: "icon-badge-warning" },
    { label: "Sent back", value: counts.rejected,  icon: Undo2,       badgeClass: "icon-badge-danger" },
    { label: "Suspended", value: counts.suspended, icon: ShieldAlert, badgeClass: "icon-badge-warning" },
    { label: "Banned",    value: counts.banned,    icon: Ban,         badgeClass: "icon-badge-danger" },
  ]

  return (
    <div className="page-content animate-slide-up">
      <div>
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/meals" className="hover:text-foreground transition-colors">Meals</Link>
          <span>/</span>
          <span className="text-foreground">Items</span>
        </nav>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="icon-badge icon-badge-primary h-10 w-10">
              <UtensilsCrossed className="h-5 w-5" />
            </div>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Items</h1>
              <p className="text-sm text-muted-foreground">
                Each merchant&apos;s reusable item, reviewed once however many outlets sell it. Decisions here apply
                at every outlet; to act on one outlet, open its{" "}
                <Link href="/meals/listings" className="text-primary hover:underline">listing</Link>.
              </p>
            </div>
          </div>
          <div className="flex flex-wrap items-center gap-2">
          <a
            href={`/api/catalogue/items/export?${qs}`}
            className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-primary/40 hover:text-primary"
          >
            <FileDown className="h-3.5 w-3.5" />
            Export CSV
          </a>
          </div>
        </div>
      </div>

      {(merchant || outlet) && (
        <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-primary/30 bg-primary/5 px-4 py-2.5 text-sm">
          <span className="text-foreground">
            {outlet ? (
              <>Showing items sold at <span className="font-medium">{outletName || "this location"}</span> only.</>
            ) : (
              <>Showing items from <span className="font-medium">{merchantName || "this merchant"}</span> only.</>
            )}
          </span>
          <Link href="/meals/dishes" className="view-all-link text-xs">Clear filter</Link>
        </div>
      )}

      <div className="grid gap-3 sm:grid-cols-4">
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

      <div className="flex flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1 w-fit">
        {REVIEW_TABS.map(({ value, label }) => (
          <Link
            key={value}
            href={tabHref(value)}
            className={[
              "rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors",
              statusTab === value
                ? "bg-card text-foreground shadow-[var(--shadow-xs)]"
                : "text-muted-foreground hover:text-foreground",
            ].join(" ")}
          >
            {label}
          </Link>
        ))}
      </div>

      <TableFilterBar
        searchPlaceholder="Search item or business name…"
        defaultSearch={search}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: country } : {})}
        extraFilters={[
          { name: "menuStatus", label: "On the menu", allLabel: "Any menu status", icon: "store", options: MENU_STATUS_OPTIONS, defaultValue: menuStatus },
          { name: "adminStatus", label: "Platform status", icon: "status", options: ADMIN_STATUS_OPTIONS, defaultValue: adminStatus },
          { name: "flagReason",  label: "Flagged for", allLabel: "Any finding", icon: "filter", options: FLAG_REASON_OPTIONS, defaultValue: flagReason },
        ]}
      />

      {!result ? (
        <div className="admin-card text-sm text-destructive">
          Couldn&apos;t load items. Reload the page, or check that your admin account still has access to this
          section.
        </div>
      ) : result.items.length === 0 ? (
        <EmptyState
          icon={UtensilsCrossed}
          title={
            statusTab === "all"
              ? "No items match these filters"
              : anyNeedsAttention
                ? `No ${(REVIEW_LABEL[statusTab] ?? "matching").toLowerCase()} items`
                : "Nothing needs attention"
          }
          description={
            statusTab === "all"
              ? "Nothing matches these filters. Clear the search, country or status filter to widen the view."
              : anyNeedsAttention
                ? `Nothing in this tab. Your scope has ${counts.flagged} flagged, ${counts.rejected} sent back and ${counts.suspended} suspended — switch tabs, or view all of them.`
                : "No item in your scope is flagged, sent back, suspended or banned. View all items to browse the menu as it stands."
          }
          {...(statusTab === "all" ? {} : { actionLabel: "View all items", actionHref: tabHref("all") })}
        />
      ) : (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead className="text-xs uppercase tracking-wide">Item</TableHead>
                  <TableHead className="hidden text-xs uppercase tracking-wide md:table-cell">Price</TableHead>
                  <TableHead className="text-xs uppercase tracking-wide">Review</TableHead>
                  <TableHead className="hidden text-xs uppercase tracking-wide lg:table-cell">Flags</TableHead>
                  <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
                  <TableHead className="text-right text-xs uppercase tracking-wide">Review</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>
                {result.items.map((item) => (
                  <TableRow key={item.id} className="hover:bg-muted/10">
                    <TableCell className="font-medium text-foreground">
                      <div className="flex items-center gap-3">
                        <div className="h-10 w-10 shrink-0 overflow-hidden rounded-lg bg-muted">
                          {item.mainImageUrl ? (
                            // eslint-disable-next-line @next/next/no-img-element -- public derivative, already sized
                            <img src={item.mainImageUrl} alt="" className="h-full w-full object-cover" />
                          ) : (
                            <div className="flex h-full w-full items-center justify-center text-muted-foreground">
                              <ImageOff className="h-3.5 w-3.5" />
                            </div>
                          )}
                        </div>
                        <div className="min-w-0">
                          <Link href={`/meals/dishes/${item.id}`} className="hover:text-primary hover:underline">
                            {item.name}{item.isCombo && <span className="ml-1.5 text-xs font-normal text-muted-foreground">Combo</span>}
                          </Link>
                          <p className="truncate text-xs font-normal text-muted-foreground">
                            {item.status !== "ACTIVE" && `${MENU_STATUS[item.status].label} · `}
                            {item.merchant.legalBusinessName}
                            {item.outletCount > 0 && ` · ${item.outletCount} ${item.outletCount === 1 ? "location" : "locations"}`}
                          </p>
                        </div>
                      </div>
                    </TableCell>
                    <TableCell className="hidden text-sm tabular-nums text-foreground md:table-cell">
                      {formatMenuPrice(item.basePriceMinor, item.currency)}
                    </TableCell>
                    <TableCell>
                      <span className={REVIEW_BADGE[item.reviewStatus]}>{REVIEW_LABEL[item.reviewStatus]}</span>
                    </TableCell>
                    <TableCell className="hidden text-sm text-muted-foreground lg:table-cell">
                      {item.flagReasons.length > 0
                        ? item.flagReasons.map((r) => ITEM_FLAG[r]?.short ?? r).join(", ")
                        : "—"}
                    </TableCell>
                    <TableCell>
                      <span className={ADMIN_BADGE[item.adminStatus]}>{item.adminStatus.toLowerCase()}</span>
                    </TableCell>
                    <TableCell className="text-right">
                      {/* One obvious way in. Moderating from the row would mean
                          deciding without seeing the photo, which is half of
                          what there is to judge. */}
                      <Link
                        href={`/meals/dishes/${item.id}`}
                        className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-1.5 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-primary/40 hover:text-primary"
                      >
                        View
                        <ChevronRight className="h-3.5 w-3.5" />
                      </Link>
                    </TableCell>
                  </TableRow>
                ))}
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
          basePath="/meals/dishes"
          params={{
            ...(search ? { search } : {}), ...(country ? { country } : {}),
            status: statusTab,
            ...(adminStatus ? { adminStatus } : {}), ...(menuStatus ? { menuStatus } : {}),
            ...(merchant ? { merchant, ...(merchantName ? { merchantName } : {}) } : {}),
            ...(outlet ? { outlet, ...(outletName ? { outletName } : {}) } : {}),
            ...(flagReason ? { flagReason } : {}),
          }}
          itemLabel="items"
        />
      )}
    </div>
  )
}
