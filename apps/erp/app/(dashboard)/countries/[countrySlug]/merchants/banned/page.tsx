import { BackButton } from "@/components/shared/BackButton"
import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { Ban } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { CountryMerchantsTable } from "@/components/merchants/CountryMerchantsTable"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { AdminPermissions } from "@repo/types/admin-app"
import type { Country } from "@repo/types/admin-app"
import type { MerchantListResult } from "@/types"

export const revalidate = 60
const PAGE_SIZE = 20

interface Props {
  params: Promise<{ countrySlug: string }>
  searchParams: Promise<{ page?: string; search?: string; sort?: string; dir?: string }>
}

export async function generateMetadata({ params }: Props): Promise<Metadata> {
  const { countrySlug } = await params
  return { title: `Banned merchants — ${countrySlug}` }
}

export default async function CountryBannedMerchantsPage({ params, searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_WRITE) || !session.scope.isGlobal) {
    redirect("/overview")
  }

  const { countrySlug } = await params
  const { page = "1", search = "", sort = "createdAt", dir = "desc" } = await searchParams

  let country: Country
  try {
    country = await adminFetch<Country>(`/admin/v1/countries/${countrySlug}`, { next: { revalidate: 60, tags: [`country-${countrySlug}`] } })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const qs = new URLSearchParams({ page, pageSize: String(PAGE_SIZE), countrySlug: country.slug, bannedOnly: "true", sort, dir })
  if (search) qs.set("search", search)

  const result = await adminFetch<MerchantListResult>(`/admin/v1/merchants/accounts?${qs}`, {
    next: { revalidate: 60, tags: [`country-${countrySlug}-merchant-accounts`] },
  }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <BackButton href={`/countries/${country.slug}/merchants`}>Back to Merchants</BackButton>

      <div className="admin-card flex items-center gap-4">
        <div className="icon-badge icon-badge-danger h-12 w-12">
          <Ban className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Banned Merchants</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">Permanently blocked in {country.name}. Unban from the merchant's own page.</p>
        </div>
      </div>

      <TableFilterBar showSearch searchPlaceholder="Search business or email…" defaultSearch={search} />

      <CountryMerchantsTable
        result={result}
        page={page}
        search={search}
        status=""
        sort={sort}
        dir={dir}
        basePath={`/countries/${country.slug}/merchants/banned`}
        emptyTitle="No banned merchants"
        emptyDescription="Merchants banned in this country will show up here."
      />
    </div>
  )
}
