import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import { AdminPermissions } from "@repo/types/admin-app"
import type { CountryListResult } from "@repo/types/admin-app"
import { AreaCreateForm } from "@/components/geography/markets/AreaCreateForm"

export const metadata: Metadata = { title: "New marketplace area" }
export const dynamic = "force-dynamic"

export default async function NewMarketplaceAreaPage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_WRITE)) redirect("/geography/markets")

  // The countries the admin's scope covers (the backend narrows the list),
  // and every non-retired area in scope as map context.
  const [countries, areas] = await Promise.all([
    adminFetch<CountryListResult>("/admin/v1/countries?pageSize=300", { cache: "no-store" }),
    listMarketplaceAreas().catch(() => null),
  ])
  const options = (countries.countries ?? [])
    .map((c) => ({ id: c.id, name: c.name, code: c.code, timezones: c.timezones ?? [] }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
  const context = (areas?.items ?? [])
    .filter((a) => a.state !== "RETIRED")
    .map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/geography/markets">Back to marketplace areas</BackButton>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">New marketplace area</h1>
        <p className="text-sm text-muted-foreground">Created as a draft. Authorize it once its boundary is right.</p>
      </div>
      {areas === null && (
        <p className="text-sm text-amber-700">Existing areas could not be loaded, so they are not shown on the map. The server still refuses an overlap.</p>
      )}
      <AreaCreateForm countries={options} context={context} />
    </div>
  )
}
