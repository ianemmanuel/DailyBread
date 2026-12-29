import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { History as HistoryIcon } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { HISTORY_KIND, timeText } from "@/components/meals/history-words"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { EmptyState } from "@/components/shared/EmptyState"
import { AdminPermissions } from "@repo/types/admin-app"
import { HISTORY_KINDS, type HistoryKind, type HistorySubjects } from "@/types"

export const metadata: Metadata = { title: "Catalogue history" }

interface Props {
  params      : Promise<{ kind: string }>
  searchParams: Promise<{ page?: string; search?: string; country?: string; merchant?: string; state?: string }>
}

const tab = (on: boolean) => `rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
  on ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"}`
const tabs = "flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1"

/** Everything merchants sell, and have ever sold: the way to what happened to it. */
export default async function HistoryListPage({ params, searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")
  const { kind } = await params
  if (!HISTORY_KINDS.includes(kind as HistoryKind)) notFound()
  const { title, noun } = HISTORY_KIND[kind as HistoryKind]
  const path = `/meals/history/${kind}`

  const { page = "1", ...rest } = await searchParams
  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)
  const kept = Object.fromEntries(Object.entries(rest).filter(([, v]) => v)) as Record<string, string>
  const { state = "", ...others } = kept
  const list = await adminFetch<HistorySubjects>(`/admin/v1/catalogue/history/${kind}?${new URLSearchParams({ ...kept, page })}`, { cache: "no-store" }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <PageHeader icon={HistoryIcon} title="Catalogue history" description="What happened to anything a merchant sells: who changed it, when, and from what to what. It includes what is no longer there." />
      <nav aria-label="Kind" className={tabs}>
        {HISTORY_KINDS.map((k) => (
          <Link key={k} href={`/meals/history/${k}?${new URLSearchParams(kept)}`} aria-current={k === kind ? "page" : undefined} className={tab(k === kind)}>{HISTORY_KIND[k].title}</Link>
        ))}
      </nav>
      <nav aria-label="State" className={tabs}>
        {[["", "All"], ["current", "Current"], ["removed", "Removed"]].map(([value, label]) => (
          <Link key={value} href={`${path}?${new URLSearchParams({ ...others, ...(value && { state: value }) })}`} aria-current={value === state ? "page" : undefined} className={tab(value === state)}>{label}</Link>
        ))}
      </nav>
      {kept.merchant && (
        <p className="text-sm text-foreground">Showing one merchant only. <Link href={path} className="text-primary hover:underline">Clear filter</Link></p>
      )}
      <TableFilterBar
        searchPlaceholder={`Search ${noun} or merchant…`}
        defaultSearch={kept.search ?? ""}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: kept.country ?? "" } : {})}
      />

      {!list ? (
        <div role="alert" className="admin-card text-sm text-destructive">Couldn&apos;t load the history. Reload the page, or check that your account still has access to Meals.</div>
      ) : list.subjects.length === 0 ? (
        <EmptyState icon={HistoryIcon} title={`No ${title.toLowerCase()} here`} description={Object.keys(kept).length ? "Clear the filters to widen the view." : "No merchant in your area has had one yet."} />
      ) : (
        <ul className="admin-card divide-y divide-border/60 p-0">
          {list.subjects.map((s) => (
            <li key={s.id} className="flex flex-wrap items-center justify-between gap-x-4 gap-y-1 px-4 py-3">
              <div className="min-w-0">
                <Link href={`${path}/${s.id}`} className="text-sm font-medium text-foreground hover:text-primary hover:underline">{s.name}</Link>
                {s.removedAt && <span className="badge-neutral ml-2">Removed {timeText(s.removedAt)}</span>}
                <p className="text-xs text-muted-foreground">{s.outlet && <>{s.outlet.name} · </>}{s.merchant.legalBusinessName}</p>
              </div>
              <p className="text-xs text-muted-foreground">Last changed {timeText(s.updatedAt)}</p>
            </li>
          ))}
        </ul>
      )}
      {list && <TablePagination total={list.total} page={list.page} totalPages={list.totalPages} basePath={path} params={kept} itemLabel={title.toLowerCase()} />}
    </div>
  )
}
