import { notFound } from "next/navigation"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { OutletApplicationView } from "@/components/outlets/OutletApplicationView"
import { getMenuContext } from "@/lib/merchant/menu"
import { getOutletApplication } from "@/lib/merchant/outlet-applications"
import { requirePermission } from "@/lib/merchant/guards"

export default async function OutletApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("outlets.manage")
  const { id } = await params
  const application = await getOutletApplication(id)
  if (!application) notFound()
  const { currency } = await getMenuContext()

  return (
    <PageGrid>
      <OutletApplicationView application={application} currency={currency} />
    </PageGrid>
  )
}
