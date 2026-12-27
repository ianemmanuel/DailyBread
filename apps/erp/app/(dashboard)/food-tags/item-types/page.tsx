import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Shapes } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PlatformList } from "@/components/food-tags/PlatformList"
import type { PlatformEntry } from "@/types"

export const metadata: Metadata = { title: "Item types" }

export default async function ItemTypesPage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_FOOD_TAGS_READ)) redirect("/overview")

  const data = await adminFetch<{ itemTypes: PlatformEntry[]; canManage: boolean }>("/admin/v1/catalogue/item-types", { cache: "no-store" }).catch(() => null)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={Shapes} title="Item types" description="What kind of thing a merchant sells. Every item on a menu has one." />
      {data
        ? <PlatformList kind="item-types" entries={data.itemTypes} canManage={data.canManage} />
        : <div className="admin-card text-sm text-destructive">Couldn&apos;t load item types. Reload the page to try again.</div>}
    </div>
  )
}
