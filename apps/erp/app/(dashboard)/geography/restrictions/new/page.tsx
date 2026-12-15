import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import { listOperationalZones } from "@/lib/geography/operational-zones"
import { AdminPermissions } from "@repo/types/admin-app"
import type { CountryListResult } from "@repo/types/admin-app"
import { RestrictionCreateForm } from "@/components/geography/restrictions/RestrictionCreateForm"

export const metadata: Metadata = { title: "New geographic restriction" }
export const dynamic = "force-dynamic"

export default async function NewRestrictionPage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_RESTRICTIONS_WRITE)) redirect("/geography/restrictions")

  // The countries, areas and zones the admin's scope covers (the backend
  // narrows each list). An area or zone may be restricted before it launches.
  const [countries, areas, zones] = await Promise.all([
    adminFetch<CountryListResult>("/admin/v1/countries?pageSize=300", { cache: "no-store" }).catch(() => null),
    listMarketplaceAreas().catch(() => null),
    session.permissions.includes(AdminPermissions.SETTINGS_ZONES_READ) ? listOperationalZones().catch(() => null) : Promise.resolve(null),
  ])
  const countryOptions = (countries?.countries ?? [])
    .map((c) => ({ id: c.id, name: c.name, code: c.code }))
    .sort((a, b) => a.name.localeCompare(b.name, "en"))
  const areaOptions = (areas?.items ?? []).filter((a) => a.state !== "RETIRED")
    .map((a) => ({ id: a.id, name: a.name, countryName: a.country.name, boundaries: a.boundaries, state: a.state }))
  const zoneOptions = (zones?.items ?? []).filter((z) => z.state !== "RETIRED")
    .map((z) => ({ id: z.id, name: z.name, areaName: z.area.name }))

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/geography/restrictions">Back to restrictions</BackButton>
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">New geographic restriction</h1>
        <p className="text-sm text-muted-foreground">
          Takes effect at its start time and ends by itself at its end time. The reason is internal: merchants and
          customers only ever see generic wording.
        </p>
      </div>
      {(countries === null || areas === null) && (
        <p className="text-sm text-amber-700">Some options could not be loaded; the form shows what it has.</p>
      )}
      <RestrictionCreateForm countries={countryOptions} areas={areaOptions} zones={zoneOptions} />
    </div>
  )
}
