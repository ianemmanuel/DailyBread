import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { FileClock, Inbox } from "lucide-react"
import Link from "next/link"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { MerchantApplicationStatusBadge } from "@/components/merchants/MerchantApplicationStatusBadge"
import {
  ExportLink, REVIEW_STATUS_OPTIONS, ReviewQueueControls, loadQueueCounts, queueQuery, readQueueParams, type QueueParams,
} from "@/components/review/ReviewQueue"
import { EmptyState } from "@/components/shared/EmptyState"
import { FetchError } from "@/components/shared/FetchError"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { AdminPermissions } from "@repo/types/admin-app"
import type { OutletApplicationListItem, OutletApplicationListResult } from "@/types"

export const metadata: Metadata = { title: "Outlet Applications" }

const load = (qs: string) =>
  adminFetch<OutletApplicationListResult>(`/admin/v1/merchants/outlet-applications?${qs}`, { next: { revalidate: 60, tags: ["outlet-applications"] } })

const head = "text-xs font-semibold uppercase tracking-wider text-muted-foreground"

export default async function OutletApplicationsPage({ searchParams }: { searchParams: Promise<Partial<QueueParams>> }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ)) redirect("/overview")

  const params = readQueueParams(await searchParams)
  const qs     = queueQuery(params)
  const [{ countries }, result, counts] = await Promise.all([
    getFilterableCountries(session.scope.isGlobal),
    load(qs).catch(() => null),
    loadQueueCounts((q) => load(q).then((r) => r.total), params),
  ])
  const { page, ...filters } = params
  const active = Object.fromEntries(Object.entries(filters).filter(([, v]) => v))

  return (
    <div className="page-content animate-slide-up">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3">
          <div className="icon-badge icon-badge-primary h-10 w-10"><FileClock className="h-5 w-5" /></div>
          <div>
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Outlet applications</h1>
            <p className="text-sm text-muted-foreground">Merchants asking to open an outlet, or to reopen a decommissioned one.</p>
          </div>
        </div>
        <ExportLink href={`/api/merchants/outlet-applications/export?${qs}`} />
      </div>

      <ReviewQueueControls basePath="/outlets/applications" params={params} counts={counts}
        showQueues={session.permissions.includes(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW)} />

      <TableFilterBar
        searchPlaceholder="Search outlet or merchant…"
        defaultSearch={params.search}
        statusOptions={REVIEW_STATUS_OPTIONS}
        defaultStatus={params.status}
        {...(countries.length > 1 ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: params.country } : {})}
      />

      {!result ? (
        <FetchError context="outlet applications" message="The applications could not be loaded. Reload the page to try again." />
      ) : result.applications.length === 0 ? (
        <EmptyState icon={Inbox} title={Object.keys(active).length ? "No applications match" : "No outlet applications yet"}
          description={Object.keys(active).length ? "Try another search or filter." : "Submitted outlet applications appear here."} />
      ) : (
        <div className="admin-card overflow-hidden p-0">
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="border-border/60 bg-muted/40 hover:bg-muted/40">
                  <TableHead className={`py-3 ${head}`}>Outlet</TableHead>
                  <TableHead className={`hidden sm:table-cell ${head}`}>Place &amp; format</TableHead>
                  <TableHead className={head}>Status</TableHead>
                  <TableHead className={`hidden md:table-cell ${head}`}>Reviewer</TableHead>
                  <TableHead className={`hidden lg:table-cell ${head}`}>Submitted</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{result.applications.map((a) => <Row key={a.id} app={a} />)}</TableBody>
            </Table>
          </div>
          <TablePagination total={result.total} page={page} totalPages={result.totalPages} basePath="/outlets/applications" params={active} itemLabel="applications" />
        </div>
      )}
    </div>
  )
}

function Row({ app }: { app: OutletApplicationListItem }) {
  return (
    <TableRow className="group border-border/50 hover:bg-muted/20">
      <TableCell className="py-3.5">
        <Link href={`/outlets/applications/${app.id}`} className="block min-w-0">
          <p className="truncate font-medium text-foreground transition-colors group-hover:text-primary">{app.name ?? "Unnamed outlet"}</p>
          <p className="truncate text-xs text-muted-foreground">{app.merchant.legalBusinessName}</p>
        </Link>
      </TableCell>
      <TableCell className="hidden sm:table-cell">
        <p className="text-sm text-foreground">{[app.cityName, app.country.name].filter(Boolean).join(", ")}</p>
        <p className="text-xs text-muted-foreground">{app.operatingFormatName ?? "—"}</p>
      </TableCell>
      <TableCell>
        <div className="flex flex-wrap items-center gap-1.5">
          <MerchantApplicationStatusBadge status={app.status} />
          {app.kind === "REASSESSMENT" && <span className="badge-info">Reopening</span>}
          {app.riskLevel === "HIGH" && <span className="badge-danger">High risk</span>}
          {app.escalatedByAdminId && <span className="badge-warning">Escalated</span>}
        </div>
      </TableCell>
      <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
        {app.assignedReviewerId ? app.assignedReviewerName ?? "Assigned" : "Unassigned"}
      </TableCell>
      <TableCell className="hidden text-xs tabular-nums text-muted-foreground lg:table-cell">
        {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"}
      </TableCell>
    </TableRow>
  )
}
