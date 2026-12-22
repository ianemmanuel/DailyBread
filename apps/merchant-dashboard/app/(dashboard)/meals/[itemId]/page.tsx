import { notFound } from "next/navigation"
import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { MealForm } from "@/components/meals/MealForm"
import { MealReviewNotice } from "@/components/meals/MealReviewNotice"
import { MealDiscountNotice } from "@/components/meals/MealDiscountNotice"
import { MealOutletAvailability } from "@/components/meals/MealOutletAvailability"
import { MealLifecycleActions } from "@/components/meals/MealLifecycleActions"
import { getMenuItem, getMenuContext } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import { canUse } from "@/lib/merchant/access"

export const metadata = { title: "Edit meal" }

export default async function EditMealPage({ params }: { params: Promise<{ itemId: string }> }) {
  await requireSetupAccess()
  const session = await requirePermission("menu.manage", "listings.availability.manage")
  // An OUTLET_MANAGER may 86 this dish at its outlets but not edit the menu:
  // the form and the lifecycle actions are left out (the backend refuses the
  // writes regardless), and a restricted member sees only its own outlets.
  const canEditMenu = canUse(session.membership, "menu.manage")
  const reach = session.membership?.outletScope === "RESTRICTED" ? session.membership.outletIds : null

  const { itemId } = await params
  // Currency comes from the same context the form already needs, so the
  // discount notice adds no extra round trip.
  const [item, context] = await Promise.all([getMenuItem(itemId), getMenuContext()])
  if (!item) notFound()

  return (
    <PageGrid>
      <Link
        href="/meals"
        className="group inline-flex w-fit items-center gap-2 text-sm text-[var(--muted-foreground)] transition-colors hover:text-[var(--foreground)]"
      >
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
        Back to menu
      </Link>
      <PageHeader
        title={item.name}
        description="Editing here updates this dish at every location that serves it."
      />
      <MealReviewNotice item={item} />
      <MealDiscountNotice
        discounts={item.discounts}
        outlets={item.outlets}
        currency={context.currency}
      />
      <MealOutletAvailability item={reach ? { ...item, outlets: item.outlets.filter((o) => reach.includes(o.outletId)) } : item} />
      {/* Keyed on the saved version: after a save the page refreshes in place,
          and the form must re-seed from what the server now holds — a photo
          the last save published is no longer the staged upload the form's
          state still names. */}
      {canEditMenu ? (
        <>
          <MealForm key={item.updatedAt} item={item} />
          <MealLifecycleActions item={item} />
        </>
      ) : (
        <p className="text-sm text-muted-foreground">Only a merchant admin can edit this dish. You can mark it sold out at your locations above.</p>
      )}
    </PageGrid>
  )
}
