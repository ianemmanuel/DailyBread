import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { OutletApplicationForm } from "@/components/outlets/OutletApplicationForm"
import { getOutletFormOptions } from "@/lib/merchant/outlet-applications"
import { requirePermission } from "@/lib/merchant/guards"

export default async function OutletCreatePage() {
  await requirePermission("outlets.manage")
  const options = await getOutletFormOptions()

  return (
    <PageGrid>
      <PageHeader
        title="Add an outlet"
        description="Tell us about the kitchen location. We review each new outlet before it can start trading."
      />
      <div className="mx-auto w-full max-w-2xl">
        <OutletApplicationForm {...options} />
      </div>
    </PageGrid>
  )
}
