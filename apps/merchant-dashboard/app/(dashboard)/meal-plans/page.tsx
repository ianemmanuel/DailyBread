import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { ComingSoon } from "@/components/dashboard/layout/ComingSoon"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Meal Plans" }

export default async function MealPlansPage() {
  await requireSetupAccess()
  await requirePermission("menu.manage")

  return (
    <PageGrid>
      <PageHeader title="Meal Plans" description="Subscription meal plans you offer." />
      <ComingSoon feature="Meal Plans" />
    </PageGrid>
  )
}
