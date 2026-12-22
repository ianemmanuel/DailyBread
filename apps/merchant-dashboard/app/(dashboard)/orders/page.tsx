import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { ComingSoon } from "@/components/dashboard/layout/ComingSoon"
import { requireOperationalAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Orders" }

export default async function OrdersPage() {
  await requireOperationalAccess()
  await requirePermission("orders.manage")

  return (
    <PageGrid>
      <PageHeader title="Orders" description="Incoming orders across your outlets." />
      <ComingSoon feature="Orders" />
    </PageGrid>
  )
}
