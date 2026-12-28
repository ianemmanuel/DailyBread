import Link from "next/link"
import { ArrowLeft } from "lucide-react"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { MealForm } from "@/components/meals/MealForm"
import { NotLiveYet } from "@/components/menus/NotLiveYet"
import { getMenuContext, getMenuPricing } from "@/lib/merchant/menu"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"

export const metadata = { title: "Add an item" }

export default async function CreateMealPage({ searchParams }: { searchParams: Promise<{ kind?: string }> }) {
  await requireSetupAccess()
  await requirePermission("menu.manage")
  const combo = (await searchParams).kind === "combo"
  const [context, pricing] = await Promise.all([getMenuContext(), getMenuPricing()])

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
        title={combo ? "Add a combo" : "Add an item"}
        description={combo
          ? "Several items sold together at one price. Save it as a draft to finish later."
          : "Write it once and sell it at any of your locations, at its own price where it differs. Save it as a draft to finish later."}
      />
      {combo && <NotLiveYet>Customers can&apos;t see or order combos yet. You can build and price yours now.</NotLiveYet>}
      <MealForm context={context} tax={pricing?.tax ?? null} combo={combo} />
    </PageGrid>
  )
}
