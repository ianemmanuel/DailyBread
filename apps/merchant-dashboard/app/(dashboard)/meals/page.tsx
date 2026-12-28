import Link from "next/link"
import { Layers, Plus, UtensilsCrossed } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { ListPagination } from "@/components/dashboard/layout/ListPagination"
import { FailedChangeNotice } from "@/components/meals/FailedChangeNotice"
import { MealCard } from "@/components/meals/MealCard"
import { getMenuItems, getMenuContext, getMenuPricing } from "@/lib/merchant/menu"
import { getLatestFailedChange } from "@/lib/merchant/menus"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import { canUse } from "@/lib/merchant/access"
import type { ItemStatus } from "@/lib/queries/menu"
import { cn } from "@/lib/utils"

export const metadata = { title: "Meals" }

const PAGE_SIZE = 12

const TABS: { status?: ItemStatus; label: string; empty: string }[] = [
  { label: "All", empty: "" },
  { status: "ACTIVE", label: "On the menu", empty: "Nothing on the menu yet" },
  { status: "DRAFT", label: "Drafts", empty: "No drafts" },
  { status: "ARCHIVED", label: "Archived", empty: "Nothing archived" },
]

type Search = Record<string, string | string[] | undefined>
const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

/*
 * The merchant's menu. Authoring, so it is available before they go live — a
 * merchant builds their menu while banking is still being verified.
 */
export default async function MealsPage({ searchParams }: { searchParams: Promise<Search> }) {
  await requireSetupAccess()
  const session = await requirePermission("menu.manage", "listings.availability.manage")
  // Outlet managers and staff mark an item sold out but don't write the menu: no Add button
  // (display only; the routes refuse the writes regardless).
  const canEditMenu = canUse(session.membership, "menu.manage")

  const sp     = await searchParams
  const search = one(sp.search)
  const page   = Math.max(1, Number(one(sp.page) ?? 1) || 1)

  const tab    = TABS.find((t) => t.status === one(sp.status)) ?? TABS[0]!

  const [list, context, failed] = await Promise.all([
    getMenuItems({ search, status: tab.status, page, pageSize: PAGE_SIZE }),
    getMenuContext(),
    canEditMenu ? getLatestFailedChange() : undefined,
  ])
  const pricing = list.items.length ? await getMenuPricing(list.items.map((i) => i.id)) : null

  const buildHref = (nextPage: number) => {
    const qs = new URLSearchParams()
    if (tab.status) qs.set("status", tab.status)
    if (search) qs.set("search", search)
    if (nextPage > 1) qs.set("page", String(nextPage))
    return qs.toString() ? `/meals?${qs}` : "/meals"
  }

  return (
    <PageGrid>
      <div className="flex flex-wrap items-start justify-between gap-3">
        <PageHeader
          title="Meals"
          description="Write an item once and sell it at whichever locations serve it."
        />
        {canEditMenu && (
          <div className="flex flex-wrap gap-2">
            <Button asChild variant="outline" className="gap-1.5 rounded-full">
              <Link href="/meals/create?kind=combo"><Layers className="size-4" />Add a combo</Link>
            </Button>
            <Button asChild className="gap-1.5 rounded-full">
              <Link href="/meals/create"><Plus className="size-4" />Add an item</Link>
            </Button>
          </div>
        )}
      </div>

      <FailedChangeNotice change={failed} />

      {context.outlets.length > 0 && (
        <nav aria-label="The menu at one location" className="flex flex-wrap items-center gap-x-3 gap-y-1 text-sm">
          <span className="text-muted-foreground">Sold out and order at</span>
          {context.outlets.map((o) => <Link key={o.id} href={`/outlets/${o.id}/menu`} className="font-medium text-primary hover:underline">{o.name}</Link>)}
        </nav>
      )}

      <nav aria-label="Items by status" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link
            key={t.label}
            href={`/meals${t.status ? `?status=${t.status}` : ""}`}
            aria-current={t === tab ? "page" : undefined}
            className={cn(
              "rounded-full border px-3 py-1.5 text-xs font-medium transition-colors",
              t === tab ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground",
            )}
          >
            {t.label}
          </Link>
        ))}
      </nav>

      {list.items.length === 0 ? (
        <div className="dash-card p-10 text-center">
          <div className="mx-auto flex size-12 items-center justify-center rounded-full bg-primary/10">
            <UtensilsCrossed className="size-5 text-primary" />
          </div>
          <h2 className="mt-4 text-sm font-semibold text-foreground">
            {search ? "No items match that search" : tab.empty || "Your menu is empty"}
          </h2>
          <p className="mx-auto mt-1 max-w-sm text-xs leading-relaxed text-muted-foreground">
            {search
              ? "Try a different word, or clear the search to see everything."
              : canEditMenu
                ? "Add your first item. You can build the whole menu now, before you start selling."
                : "A merchant admin adds the items; you can mark them sold out here once they exist."}
          </p>
          {!search && canEditMenu && (
            <Button asChild className="mt-4 gap-1.5 rounded-full">
              <Link href="/meals/create">
                <Plus className="size-4" />
                Add an item
              </Link>
            </Button>
          )}
        </div>
      ) : (
        <div className="grid gap-4 sm:grid-cols-2 xl:grid-cols-3">
          {list.items.map((item) => (
            <MealCard key={item.id} item={item} currency={context.currency} pricing={pricing?.items.find((p) => p.id === item.id)} />
          ))}
        </div>
      )}

      <ListPagination
        page={list.page}
        pageSize={list.pageSize}
        total={list.total}
        buildHref={buildHref}
        label="items"
      />
    </PageGrid>
  )
}
