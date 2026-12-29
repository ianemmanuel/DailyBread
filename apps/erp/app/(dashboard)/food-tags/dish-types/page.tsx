import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Soup } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PlatformList } from "@/components/food-tags/PlatformList"
import type { PlatformEntry } from "@/types"

export const metadata: Metadata = { title: "Dish types" }

export default async function DishTypesPage() {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_FOOD_TAGS_READ)) redirect("/overview")

  const data = await adminFetch<{ dishTypes: PlatformEntry[]; canManage: boolean }>("/admin/v1/catalogue/dish-types", { cache: "no-store" }).catch(() => null)
  return (
    <div className="flex flex-col gap-6">
      <PageHeader icon={Soup} title="Dish types" description="The form a dish takes. A merchant may give an item up to three, and customers filter by them." />
      {data
        ? <PlatformList kind="dish-types" entries={data.dishTypes} canManage={data.canManage} />
        : <div className="admin-card text-sm text-destructive">Couldn&apos;t load dish types. Reload the page to try again.</div>}
    </div>
  )
}
