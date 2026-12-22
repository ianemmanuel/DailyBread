import type { Metadata } from "next"
import { redirect } from "next/navigation"
import Link from "next/link"
import { FileText } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { MerchantApplicationsTable } from "@/components/merchants/MerchantApplicationsTable"
import { HowApplicationReviewDialog } from "@/components/merchants/HowApplicationReviewDialog"
import {
  ExportLink, REVIEW_STATUS_OPTIONS, ReviewQueueControls, loadQueueCounts, queueQuery, readQueueParams, type QueueParams,
} from "@/components/review/ReviewQueue"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { AdminPermissions } from "@repo/types/admin-app"
import type { ApplicationListResult } from "@/types"

export const metadata: Metadata = { title: "Merchant Applications" }

const load = (qs: string) =>
  adminFetch<ApplicationListResult>(`/admin/v1/merchants/applications?${qs}`, { next: { revalidate: 60, tags: ["merchant-applications"] } })

export default async function MerchantApplicationsPage({ searchParams }: { searchParams: Promise<Partial<QueueParams>> }) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_APPLICATIONS_READ)) redirect("/merchants")

  const params = readQueueParams(await searchParams)
  const qs     = queueQuery(params)
  const [{ countries }, result, counts] = await Promise.all([
    getFilterableCountries(session.scope.isGlobal),
    load(qs).catch(() => null),
    loadQueueCounts((q) => load(q).then((r) => r.total), params),
  ])

  return (
    <div className="page-content animate-slide-up">
      <div>
        <nav className="flex items-center gap-1.5 text-xs text-muted-foreground">
          <Link href="/merchants" className="transition-colors hover:text-foreground">Merchants</Link>
          <span>/</span>
          <span className="text-foreground">Applications</span>
        </nav>
        <div className="mt-2 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3">
            <div className="icon-badge icon-badge-primary h-10 w-10"><FileText className="h-5 w-5" /></div>
            <div>
              <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Applications</h1>
              <p className="text-sm text-muted-foreground">Businesses applying to become merchants.</p>
            </div>
          </div>
          <ExportLink href={`/api/merchants/applications/export?${qs}`} />
        </div>
      </div>

      <ReviewQueueControls basePath="/merchants/applications" params={params} counts={counts}
        showQueues={session.permissions.includes(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW)} />

      <TableFilterBar
        searchPlaceholder="Search business, owner or email…"
        defaultSearch={params.search}
        statusOptions={REVIEW_STATUS_OPTIONS}
        defaultStatus={params.status}
        {...(countries.length > 1 ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: params.country } : {})}
      />

      <MerchantApplicationsTable result={result} params={params} />

      <div className="flex justify-center"><HowApplicationReviewDialog /></div>
    </div>
  )
}
