import Link from "next/link"
import { BookOpen, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { MenuCard } from "@/components/menus/MenuCard"
import { NotLiveYet } from "@/components/menus/NotLiveYet"
import { getMenus } from "@/lib/merchant/menus"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Menus" }

/*
 * Every menu the merchant has. Authoring, so available before going live, like
 * items. A failed read throws to the error boundary rather than rendering as an
 * empty list.
 */
export default async function MenusPage() {
  await requireSetupAccess()
  await requirePermission("menu.manage")
  const menus = await getMenus()
  const add = <Button asChild className="gap-1.5 rounded-full"><Link href="/menus/create"><Plus className="size-4" />New menu</Link></Button>

  return (
    <PageGrid>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader title="Menus" description="Group your items into named menus, like Breakfast or All day, and say where and when each is served." />
        {add}
      </div>
      <NotLiveYet>Customers don&apos;t see menus yet: they see every item a location sells. Set yours up now and they&apos;ll be ready.</NotLiveYet>
      {menus.length === 0 ? (
        <div className="dash-card flex flex-col items-center gap-2 p-10 text-center">
          <span className="flex size-12 items-center justify-center rounded-full bg-primary/10"><BookOpen className="size-5 text-primary" /></span>
          <h2 className="text-sm font-semibold text-foreground">No menus yet</h2>
          <p className="max-w-sm text-xs leading-relaxed text-muted-foreground">Make one menu and serve it at any of your locations. Each keeps its own prices.</p>
          {add}
        </div>
      ) : (
        <div className="grid gap-4 md:grid-cols-2 xl:grid-cols-3">{menus.map((menu) => <MenuCard key={menu.id} menu={menu} />)}</div>
      )}
    </PageGrid>
  )
}
