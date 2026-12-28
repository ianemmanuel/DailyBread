import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { CalendarClock } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { StatusTabs } from "@/components/meals/StatusTabs"
import { CHANGE_STATE, changeText, localTimeText } from "@/components/meals/catalogue-words"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { AdminPermissions } from "@repo/types/admin-app"
import type { AdminScheduledChangeList } from "@/types"

export const metadata: Metadata = { title: "Scheduled changes" }

const PATH = "/meals/scheduled"
type Search = Promise<{ page?: string; country?: string; status?: string; merchant?: string }>

/** What merchants set to happen later, and what became of it: read only. */
export default async function ScheduledChangesPage({ searchParams }: { searchParams: Search }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")

  const { page = "1", ...rest } = await searchParams
  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)
  const kept = Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) as Record<string, string>
  const list = await adminFetch<AdminScheduledChangeList>(`/admin/v1/catalogue/scheduled-changes?${new URLSearchParams({ ...kept, page })}`, { cache: "no-store" }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <PageHeader icon={CalendarClock} title="Scheduled changes" description="Prices and menus that merchants set to change at a later time. Set and cancelled by the merchant, view only." />
      {kept.merchant && (
        <p className="text-sm text-foreground">Showing one merchant only. <Link href={PATH} className="text-primary hover:underline">Clear filter</Link></p>
      )}
      <StatusTabs path={PATH} kept={kept} value={kept.status ?? ""} options={Object.entries(CHANGE_STATE).map(([value, s]) => ({ value, label: s.label }))} />
      {showFilter && (
        <TableFilterBar countryOptions={countries.map((c) => ({ value: c.slug, label: c.name }))} defaultCountry={kept.country ?? ""} />
      )}

      {!list ? (
        <div role="alert" className="admin-card text-sm text-destructive">Couldn&apos;t load scheduled changes. Reload the page, or check that your account still has access to Meals.</div>
      ) : list.scheduledChanges.length === 0 ? (
        <EmptyState icon={CalendarClock} title="Nothing scheduled here" description={Object.keys(kept).length ? "Clear the filters to widen the view." : "No merchant in your area has scheduled a change yet."} />
      ) : (
        <ul className="space-y-3">
          {list.scheduledChanges.map((c) => (
            <li key={c.id} className="admin-card space-y-1">
              <div className="flex flex-wrap items-center gap-2">
                <span className="text-sm font-medium text-foreground">{changeText(c, c.currency)}</span>
                <span className={CHANGE_STATE[c.status].badge}>{CHANGE_STATE[c.status].label}</span>
              </div>
              <p className="text-sm text-foreground">
                {c.menu && c.menu.name}
                {c.item && <Link href={`/meals/dishes/${c.item.id}`} className="text-primary hover:underline">{c.item.name}</Link>}
                {c.outlet && <> at <Link href={`/outlets/${c.outlet.id}`} className="text-primary hover:underline">{c.outlet.name}</Link></>}
                {" · "}<Link href={`/merchants/accounts/${c.merchant.id}`} className="text-primary hover:underline">{c.merchant.legalBusinessName}</Link>
              </p>
              <p className="text-xs text-muted-foreground">Set for {localTimeText(c)}</p>
              {c.failure && <p className="text-xs text-foreground">What the merchant was told: {c.failure.message}</p>}
            </li>
          ))}
        </ul>
      )}
      {list && <TablePagination total={list.total} page={list.page} totalPages={list.totalPages} basePath={PATH} params={kept} itemLabel="scheduled changes" />}
    </div>
  )
}
