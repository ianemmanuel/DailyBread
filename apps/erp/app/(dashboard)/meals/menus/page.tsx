import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { BookOpen } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { MenuFacts } from "@/components/meals/MenuFacts"
import { StatusTabs } from "@/components/meals/StatusTabs"
import { MENU_STATE } from "@/components/meals/catalogue-words"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { AdminPermissions } from "@repo/types/admin-app"
import type { AdminMenuList } from "@/types"

export const metadata: Metadata = { title: "Menus" }

const PATH = "/meals/menus"
type Search = Promise<{ page?: string; search?: string; country?: string; status?: string; merchant?: string; outlet?: string }>

/** Merchants' menus: read only. What the platform controls is the items on them, and their names (Menu names). */
export default async function MenusPage({ searchParams }: { searchParams: Search }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")

  const { page = "1", ...rest } = await searchParams
  const { search = "", country = "", status = "" } = rest
  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)
  const kept = Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) as Record<string, string>
  const list = await adminFetch<AdminMenuList>(`/admin/v1/catalogue/menus?${new URLSearchParams({ ...kept, page })}`, { cache: "no-store" }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <PageHeader icon={BookOpen} title="Menus" description="How merchants arrange what they sell, and when. Set by the merchant, view only: act on an item from its own page. Once an outlet has a published menu, customers are sold only what is on one there." />
      {(kept.merchant || kept.outlet) && (
        <p className="text-sm text-foreground">
          Showing one {kept.outlet ? "outlet" : "merchant"} only. <Link href={PATH} className="text-primary hover:underline">Clear filter</Link>
        </p>
      )}
      <StatusTabs path={PATH} kept={kept} value={status} options={Object.entries(MENU_STATE).map(([value, s]) => ({ value, label: s.label }))} />
      <TableFilterBar
        searchPlaceholder="Search menu or merchant…"
        defaultSearch={search}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: country } : {})}
      />

      {!list ? (
        <div role="alert" className="admin-card text-sm text-destructive">Couldn&apos;t load menus. Reload the page, or check that your account still has access to Meals.</div>
      ) : list.menus.length === 0 ? (
        <EmptyState icon={BookOpen} title="No menus here" description={Object.keys(kept).length ? "Clear the filters to widen the view." : "No merchant in your area has made a menu yet."} />
      ) : (
        <div className="space-y-3">
          {list.menus.map((m) => (
            <article key={m.id} className="admin-card">
              <MenuFacts menu={m}>
                <Link href={`/merchants/accounts/${m.merchant.id}`} className="text-xs text-primary hover:underline">{m.merchant.legalBusinessName}</Link>
                {" · "}<Link href={`/meals/history/menus/${m.id}`} className="text-xs text-primary hover:underline">History</Link>
              </MenuFacts>
            </article>
          ))}
        </div>
      )}
      {list && <TablePagination total={list.total} page={list.page} totalPages={list.totalPages} basePath={PATH} params={kept} itemLabel="menus" />}
    </div>
  )
}
