import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { OutletApplicationList } from "@/components/outlets/OutletApplicationList"
import { getOutletApplications } from "@/lib/merchant/outlet-applications"
import { requirePermission } from "@/lib/merchant/guards"

export default async function OutletApplicationsPage() {
  await requirePermission("outlets.manage")
  const applications = await getOutletApplications()

  return (
    <PageGrid>
      <PageHeader title="Outlet applications" description="Every outlet you've asked us to open or reopen." />
      {applications.length === 0
        ? <p className="py-12 text-center text-sm text-muted-foreground">You haven&apos;t applied for an outlet yet.</p>
        : <OutletApplicationList applications={applications} />}
    </PageGrid>
  )
}
