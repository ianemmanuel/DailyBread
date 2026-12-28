import { notFound } from "next/navigation"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { BackLink } from "@/components/menus/BackLink"
import { OutletMenuView } from "@/components/menus/OutletMenuView"
import { canUse } from "@/lib/merchant/access"
import { getMenuContext } from "@/lib/merchant/menu"
import { getOutletMenu } from "@/lib/merchant/menus"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Menu here" }

/** What one location sells and is out of. A location the member does not work at is not found. */
export default async function OutletMenuPage({ params }: { params: Promise<{ id: string }> }) {
  await requireSetupAccess()
  const session = await requirePermission("menu.manage", "listings.availability.manage")
  const { id } = await params
  const [menu, context] = await Promise.all([getOutletMenu(id), getMenuContext()])
  if (!menu) notFound()
  return (
    <PageGrid>
      <BackLink href="/meals">Back to meals</BackLink>
      <PageHeader title={`Menu at ${menu.outlet.name}`} description="What this location sells, and what it is out of." />
      <OutletMenuView menu={menu} currency={context.currency} canArrange={canUse(session.membership, "menu.manage")}
        canSellOut={canUse(session.membership, "listings.availability.manage") || canUse(session.membership, "menu.manage")} />
    </PageGrid>
  )
}
