import Link from "next/link"
import { Plus, TrendingUp } from "lucide-react"
import { Button } from "@/components/ui/button"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { ListPagination } from "@/components/dashboard/layout/ListPagination"
import { OutletCard } from "@/components/outlets/OutletCard"
import { DefaultHoursButton } from "@/components/outlets/OutletHoursCard"
import { OutletFilterBar } from "@/components/outlets/OutletFilterBar"
import { OutletsEmptyState } from "@/components/outlets/OutletsEmptyState"
import { getDefaultHours, getOutlets, getOutletCities } from "@/lib/merchant/outlets"
import { requireSetupAccess } from "@/lib/merchant/guards"
import { canUse } from "@/lib/merchant/access"
import { getOutletApplications } from "@/lib/merchant/outlet-applications"
import { isOpen } from "@/lib/applications"
import { OutletApplicationList } from "@/components/outlets/OutletApplicationList"

const PAGE_SIZE = 12

type Search = Record<string, string | string[] | undefined>

const one = (v: string | string[] | undefined) => (Array.isArray(v) ? v[0] : v)

export default async function OutletsPage({
  searchParams,
}: {
  searchParams: Promise<Search>
}) {
  const session   = await requireSetupAccess()
  const canManage = canUse(session.membership, "outlets.manage")

  const sp     = await searchParams
  const search = one(sp.search)
  const status = one(sp.status)
  const cityId = one(sp.cityId)
  const page   = Math.max(1, Number(one(sp.page) ?? 1) || 1)

  const canSetHours = canUse(session.membership, "merchant.profile.manage")

  const [list, cities, applications, defaultHours] = await Promise.all([
    getOutlets({ search, status, cityId, page, pageSize: PAGE_SIZE }),
    getOutletCities(),
    // Its failure must not hide the outlets, nor read as "no applications".
    canManage ? getOutletApplications().catch(() => null) : [],
    // null: could not be read, so not offered for editing over.
    canSetHours ? getDefaultHours().catch(() => null) : null,
  ])

  const open = applications?.filter((a) => isOpen(a.status)) ?? []

  const buildHref = (nextPage: number) => {
    const qs = new URLSearchParams()
    if (search) qs.set("search", search)
    if (status) qs.set("status", status)
    if (cityId) qs.set("cityId", cityId)
    if (nextPage > 1) qs.set("page", String(nextPage))
    return qs.size ? `/outlets?${qs}` : "/outlets"
  }

  return (
    <PageGrid>
      <PageHeader
        title="Your Outlets"
        description="Manage your kitchen locations and operating settings."
        actions={
          <div className="flex flex-wrap items-center gap-2">
            <Button asChild variant="outline" className="gap-2 rounded-xl">
              <Link href="/outlets/revenue"><TrendingUp className="size-4" />Revenue</Link>
            </Button>
            {defaultHours && <DefaultHoursButton existing={defaultHours.hours} />}
            {canManage && (
              <Button asChild className="gap-2 rounded-xl">
                <Link href="/outlets/create"><Plus className="size-4" />Add outlet</Link>
              </Button>
            )}
          </div>
        }
      />

      {canManage && (applications === null || applications.length > 0) && (
        <section className="space-y-3">
          <div className="flex items-center justify-between gap-3">
            <h2 className="text-base font-semibold text-foreground">Applications in progress</h2>
            <Link href="/outlets/applications" className="text-sm font-medium text-primary hover:underline">All applications</Link>
          </div>
          {applications === null
            ? <p className="text-sm text-muted-foreground">Your applications couldn&apos;t be loaded. Refresh to try again.</p>
            : open.length === 0
              ? <p className="text-sm text-muted-foreground">Nothing in progress.</p>
              : <OutletApplicationList applications={open} />}
        </section>
      )}

      <OutletFilterBar cities={cities} />

      {list.outlets.length === 0 ? (
        <OutletsEmptyState filtered={Boolean(search || status || cityId)} canAdd={canManage} />
      ) : (
        <>
          <div className="grid gap-5 sm:grid-cols-2 xl:grid-cols-3">
            {list.outlets.map((outlet) => <OutletCard key={outlet.id} outlet={outlet} />)}
          </div>
          <ListPagination
            page={list.page}
            pageSize={list.pageSize}
            total={list.total}
            buildHref={buildHref}
            label="outlets"
          />
        </>
      )}
    </PageGrid>
  )
}
