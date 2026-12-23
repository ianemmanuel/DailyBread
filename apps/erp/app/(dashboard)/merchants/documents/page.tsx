import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { FileCheck2 } from "lucide-react"
import { DocumentFile } from "@/components/documents/DocumentFile"
import { EmptyState } from "@/components/shared/EmptyState"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { TablePagination } from "@/components/shared/TablePagination"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getFilterableCountries } from "@/lib/countries/filterable-countries"
import { AdminPermissions } from "@repo/types/admin-app"
import type { DocumentQueueResult } from "@/types"

export const metadata: Metadata = { title: "Documents" }

interface PageProps {
  searchParams: Promise<{ page?: string; search?: string; country?: string; status?: string; subject?: string }>
}

const TABS = [["PENDING", "Waiting for review"], ["ALL", "All"]] as const

/**
 * The documents of live merchants and outlets, oldest first: new ones and
 * renewals in one queue. An application's documents are reviewed with it.
 */
export default async function DocumentQueuePage({ searchParams }: PageProps) {
  const session = await getAdminSession()
  const has = (p: string) => (session.permissions as string[]).includes(p)
  if (!has(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW) && !has(AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW)) redirect("/merchants")

  const params  = await searchParams
  const page    = params.page ?? "1"
  const search  = params.search ?? ""
  const country = params.country ?? ""
  const subject = params.subject ?? ""
  const status  = params.status === "ALL" ? "ALL" : "PENDING"

  const { countries, showFilter } = await getFilterableCountries(session.scope.isGlobal)
  const countryId = countries.find((c) => c.slug === country)?.id

  const qs = new URLSearchParams({ page, pageSize: "20", status })
  if (search) qs.set("search", search)
  if (subject) qs.set("subject", subject)
  if (countryId) qs.set("countryId", countryId)
  const result = await adminFetch<DocumentQueueResult>(`/admin/v1/merchants/documents?${qs}`, { cache: "no-store" }).catch(() => null)

  const kept = { ...(search ? { search } : {}), ...(country ? { country } : {}), ...(subject ? { subject } : {}) }

  return (
    <div className="page-content animate-slide-up">
      <div className="flex items-center gap-3">
        <div className="icon-badge icon-badge-primary h-10 w-10"><FileCheck2 className="h-5 w-5" /></div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Documents</h1>
          <p className="text-sm text-muted-foreground">New documents and renewals from merchants and outlets already on the platform.</p>
        </div>
      </div>

      <nav className="flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1" aria-label="Which documents">
        {TABS.map(([value, label]) => (
          <Link key={value} href={`/merchants/documents?${new URLSearchParams({ ...kept, status: value })}`} aria-current={status === value ? "page" : undefined}
            className={["rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors", status === value ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"].join(" ")}>
            {label}
          </Link>
        ))}
      </nav>

      <TableFilterBar
        searchPlaceholder="Search business or outlet name…"
        defaultSearch={search}
        {...(showFilter ? { countryOptions: countries.map((c) => ({ value: c.slug, label: c.name })), defaultCountry: country } : {})}
        extraFilters={[{ name: "subject", label: "Belongs to", icon: "store", defaultValue: subject, options: [{ value: "MERCHANT", label: "Merchant" }, { value: "OUTLET", label: "Outlet" }] }]}
      />

      {!result && <div className="admin-card text-sm text-destructive">The documents could not be loaded. Reload the page.</div>}
      {result && result.documents.length === 0 && (
        <EmptyState icon={FileCheck2} title={status === "PENDING" ? "Nothing is waiting" : "No documents"} description="Clear the search or the filters if you expected some." />
      )}
      {result && result.documents.length > 0 && (
        <>
          <ul className="space-y-2">
            {result.documents.map((d) => (
              <li key={`${d.subject}-${d.id}`} className="admin-card space-y-2.5">
                <div>
                  <p className="flex flex-wrap items-center gap-1.5 text-sm font-medium text-foreground">
                    {d.documentType.name}{d.isRenewal && <span className="badge-info">Renewal</span>}
                  </p>
                  <p className="text-xs text-muted-foreground">
                    <Link href={`/merchants/accounts/${d.merchant.id}`} className="hover:text-primary hover:underline">{d.merchant.legalBusinessName}</Link>
                    {d.outlet && <> · <Link href={`/outlets/${d.outlet.id}`} className="hover:text-primary hover:underline">{d.outlet.name}</Link></>}
                    {" · "}{d.country.name}
                  </p>
                </div>
                <DocumentFile doc={{ ...d, documentNumber: null, issueDate: null, rejectionReason: null, revisionNotes: null }} subject={d.subject} name={d.documentType.name} canOpen canSeeHistory isRenewal={d.isRenewal}
                  canDecide={result.canReview && d.status === "PENDING"} canInvalidate={result.canReview && d.status === "APPROVED"} />
              </li>
            ))}
          </ul>
          <TablePagination total={result.total} page={page} totalPages={result.totalPages} basePath="/merchants/documents" params={{ ...kept, status }} itemLabel="documents" />
        </>
      )}
    </div>
  )
}
