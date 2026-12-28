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
import { MealOfferings } from "@/components/meals/MealOfferings"
import { MealPriceSchedule } from "@/components/meals/MealPriceSchedule"
import { NotLiveYet } from "@/components/menus/NotLiveYet"
import { definitionKey } from "@/lib/menu/item-form"
import { formatPrice } from "@/lib/menu/money"
import { getMenuItem, getMenuContext, getMenuPricing } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import { canUse } from "@/lib/merchant/access"

export const metadata = { title: "Edit item" }

export default async function EditMealPage({ params }: { params: Promise<{ itemId: string }> }) {
  await requireSetupAccess()
  const session = await requirePermission("menu.manage", "listings.availability.manage")
  // Outlet managers and staff may mark this item sold out where they work but
  // not edit the menu: the form and the lifecycle actions are left out (the
  // backend refuses the writes regardless). The item already carries only the
  // outlets this member covers.
  const canEditMenu = canUse(session.membership, "menu.manage")

  const { itemId } = await params
  const [item, context, pricing] = await Promise.all([getMenuItem(itemId), getMenuContext(), getMenuPricing([itemId])])
  if (!item) notFound()

  return (
    <PageGrid>
      <Link
        href="/meals"
        className="group inline-flex w-fit items-center gap-2 text-sm text-muted-foreground transition-colors hover:text-foreground"
      >
        <ArrowLeft className="size-4 transition-transform group-hover:-translate-x-0.5" />
        Back to menu
      </Link>
      <PageHeader
        title={item.name}
        description={canEditMenu ? "Editing here updates this item at every location that sells it." : `${formatPrice(item.basePriceMinor, context.currency)}${item.description ? ` · ${item.description}` : ""}`}
      />
      {item.isCombo && <NotLiveYet>This is a combo. Customers can&apos;t see or order combos yet; you can build and price it now.</NotLiveYet>}
      <MealReviewNotice item={item} />
      <MealDiscountNotice
        pricing={pricing && (pricing.items.find((p) => p.id === item.id) ?? { id: item.id, discounts: [], outlets: [] })}
        offerings={item.offerings}
        currency={context.currency}
      />
      <MealOutletAvailability item={item} outlets={context.outlets} />
      {/* Keyed on what each form edits: after a save the page refreshes in place
          and the form starts again from what the server now holds (a published
          photo is no longer the upload its state still names), while marking
          an item sold out never throws away what is being typed. */}
      {canEditMenu ? (
        item.adminStatus !== "BANNED" && (
          <>
            <MealLifecycleActions item={item} />
            <MealOfferings
              key={JSON.stringify(item.offerings.map((o) => [o.outletId, o.price]))}
              item={item}
              outlets={context.outlets}
              currency={context.currency}
            />
            <MealPriceSchedule item={item} context={context} />
            <MealForm key={definitionKey(item)} item={item} context={context} tax={pricing?.tax ?? null} />
          </>
        )
      ) : (
        <p className="text-sm text-muted-foreground">Only a merchant admin can edit this item. You can mark it sold out at your locations above.</p>
      )}
    </PageGrid>
  )
}
