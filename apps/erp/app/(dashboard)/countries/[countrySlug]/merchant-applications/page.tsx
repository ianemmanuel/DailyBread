import { BackButton } from "@/components/shared/BackButton"
import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { FileText } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { MerchantApplicationsTable } from "@/components/merchants/MerchantApplicationsTable"
import { REVIEW_STATUS_OPTIONS, queueQuery, readQueueParams, type QueueParams } from "@/components/review/ReviewQueue"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { AdminPermissions } from "@repo/types/admin-app"
import type { Country } from "@repo/types/admin-app"
import type { ApplicationListResult } from "@/types"

export const revalidate = 60

interface Props {
  params: Promise<{ countrySlug: string }>
  searchParams: Promise<Partial<QueueParams>>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { countrySlug } = await params
  return { title: `Merchant Applications — ${countrySlug}` }
}

export default async function CountryMerchantApplicationsPage({ params, searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_WRITE) || !session.scope.isGlobal) {
    redirect("/overview")
  }

  const { countrySlug } = await params
  // The country is this page's own, never the query's.
  const queue = { ...readQueueParams(await searchParams), country: "" }

  let country: Country
  try {
    country = await adminFetch<Country>(`/admin/v1/countries/${countrySlug}`, { next: { revalidate: 60, tags: [`country-${countrySlug}`] } })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const qs = queueQuery({ ...queue, country: country.slug })

  const result = await adminFetch<ApplicationListResult>(`/admin/v1/merchants/applications?${qs}`, {
    next: { revalidate: 60, tags: ["merchant-applications"] },
  }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <BackButton href={`/countries/${country.slug}`}>Back to {country.name}</BackButton>

      <div className="admin-card flex items-center gap-4">
        <div className="icon-badge icon-badge-primary h-12 w-12">
          <FileText className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Merchant Applications</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Applications submitted from {country.name}.</p>
        </div>
      </div>

      <TableFilterBar
        searchPlaceholder="Search business or email…"
        defaultSearch={queue.search}
        statusOptions={REVIEW_STATUS_OPTIONS}
        defaultStatus={queue.status}
      />

      <MerchantApplicationsTable result={result} params={queue} basePath={`/countries/${country.slug}/merchant-applications`} />
    </div>
  )
}
