import { notFound } from "next/navigation"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { BackLink } from "@/components/menus/BackLink"
import { MenuForm } from "@/components/menus/MenuForm"
import { ReviewNote } from "@/components/meals/ReviewNote"
import { MenuStatusCard } from "@/components/menus/MenuStatusCard"
import { describeSchedule } from "@/lib/menu/schedule"
import { getMenuContext } from "@/lib/merchant/menu"
import { getMenu } from "@/lib/merchant/menus"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Menu" }

/** One menu, read and edited in place. Another merchant's id is a 404 from the
 *  backend and renders as not found here, never as "not allowed". */
export default async function MenuPage({ params }: { params: Promise<{ menuId: string }> }) {
  await requireSetupAccess()
  await requirePermission("menu.manage")
  const { menuId } = await params
  const [menu, context] = await Promise.all([getMenu(menuId), getMenuContext()])
  if (!menu) notFound()

  // The form starts again when what it edits changed, not when the menu was
  // only published: what is being typed stays.
  const key = JSON.stringify([menu.name, menu.description, menu.image?.url, menu.schedule, menu.items.map((i) => i.id), menu.outlets.map((o) => [o.id, o.schedule])])

  return (
    <PageGrid>
      <BackLink href="/menus">Back to menus</BackLink>
      <PageHeader title={menu.name} description={describeSchedule(menu.schedule)} />
      <ReviewNote review={menu} effect={`Its items stay on sale, and customers read “${menu.heading}” instead of its name and description`} />
      <MenuStatusCard menu={menu} context={context} />
      <MenuForm key={key} menu={menu} context={context} />
    </PageGrid>
  )
}
