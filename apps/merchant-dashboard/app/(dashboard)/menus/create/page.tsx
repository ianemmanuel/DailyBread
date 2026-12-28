import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { BackLink } from "@/components/menus/BackLink"
import { MenuForm } from "@/components/menus/MenuForm"
import { getMenuContext } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "New menu" }

export default async function CreateMenuPage() {
  await requireSetupAccess()
  await requirePermission("menu.manage")
  const context = await getMenuContext()
  return (
    <PageGrid>
      <BackLink href="/menus">Back to menus</BackLink>
      <PageHeader title="New menu" description="Name it, pick its items, and say where and when it's served. It starts as a draft." />
      <MenuForm context={context} />
    </PageGrid>
  )
}
