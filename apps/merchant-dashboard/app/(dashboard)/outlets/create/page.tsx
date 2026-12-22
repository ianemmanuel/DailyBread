import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { CreateOutletForm } from "@/components/outlets/CreateOutletForm"
import { backendFetch } from "@/lib/api/server"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import type { City } from "@/types/outlet"

/*
 * The ACTIVE cities of the merchant's registered country (Go backend,
 * geography slice 9), a per-request read — not cached. The Express backend
 * re-validates the chosen city's country + active status on submit.
 */
async function getCities(): Promise<City[]> {
  try {
    return await backendFetch<City[]>("/merchant/v1/geography/cities")
  } catch {
    return []
  }
}

export default async function OutletCreatePage() {
  await requireSetupAccess()
  await requirePermission("outlets.manage")
  const cities = await getCities()

  return (
    <PageGrid>
      <PageHeader
        title="Add an outlet"
        description="A kitchen location where you'll prepare and serve orders. You can add more later."
      />
      <div className="mx-auto w-full max-w-2xl">
        <CreateOutletForm cities={cities} />
      </div>
    </PageGrid>
  )
}
