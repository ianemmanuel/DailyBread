import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { ModifierLibrary } from "@/components/meals/ModifierLibrary"
import { getMenuContext } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Options" }

/*
 * The merchant's option groups. A child of /meals rather than a top-level
 * item: a group is not a thing a merchant sells, it is part of how an item is
 * sold. Outlet managers and staff may look, not edit.
 */
export default async function MealOptionsPage() {
  await requireSetupAccess()
  await requirePermission("menu.manage", "listings.availability.manage")
  const context = await getMenuContext()

  return (
    <div className="space-y-6">
      <Link
        href="/meals"
        className="inline-flex items-center gap-1.5 text-sm text-muted-foreground hover:text-foreground"
      >
        <ArrowLeft className="size-4" />
        Back to meals
      </Link>

      <PageHeader
        title="Options"
        description="Groups of choices like sizes, sides and extras. Write one once and use it on any of your items."
      />

      <ModifierLibrary context={context} />
    </div>
  )
}
