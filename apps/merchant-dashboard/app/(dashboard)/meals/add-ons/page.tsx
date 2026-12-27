import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { AddOnLibrary } from "@/components/meals/AddOnLibrary"
import { getMenuContext } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Add-ons" }

/*
 * The merchant's add-ons: written once, used by groups of add-ons, and sold
 * out for all of them at once.
 */
export default async function AddOnsPage() {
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
        title="Add-ons"
        description="Extras a customer can put on an item, like extra cheese. Change one here and it changes everywhere it's used."
      />

      <AddOnLibrary context={context} />
    </div>
  )
}
