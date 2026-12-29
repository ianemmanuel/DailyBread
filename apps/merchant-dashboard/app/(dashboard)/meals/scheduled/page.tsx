import Link from "next/link"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { ListPagination } from "@/components/dashboard/layout/ListPagination"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { FailedChangeNotice } from "@/components/meals/FailedChangeNotice"
import { CancelChangeButton } from "@/components/meals/PendingNotice"
import { BackLink } from "@/components/menus/BackLink"
import { describeChange } from "@/lib/menu/clock"
import { getMenuContext } from "@/lib/merchant/menu"
import { getLatestFailedChange, getScheduledChanges } from "@/lib/merchant/menus"
import { requireSetupAccess, requirePermission } from "@/lib/merchant/guards"
import type { ScheduledChange, ScheduledStatus } from "@/lib/queries/menus"
import { cn } from "@/lib/utils"

export const metadata = { title: "Scheduled changes" }

const TABS: { status: ScheduledStatus; label: string; empty: string }[] = [
  { status: "PENDING", label: "To come", empty: "Nothing is scheduled. Schedule a price change on an item, or publishing on a menu." },
  { status: "FAILED", label: "Didn't happen", empty: "Every scheduled change so far has gone through." },
  { status: "APPLIED", label: "Done", empty: "Nothing yet." },
  { status: "NO_EFFECT", label: "Already so", empty: "None. A change is listed here when what it was to set was already so." },
  { status: "CANCELLED", label: "Cancelled", empty: "None." },
]
const PAGE_SIZE = 20

/** What will change by itself, what did, and what could not and why. */
export default async function ScheduledChangesPage({ searchParams }: { searchParams: Promise<{ status?: string; page?: string }> }) {
  await requireSetupAccess()
  await requirePermission("menu.manage")
  const sp = await searchParams
  const tab = TABS.find((t) => t.status === sp.status) ?? TABS[0]!
  const [list, context, failed] = await Promise.all([
    getScheduledChanges({ status: tab.status, page: Math.max(1, Number(sp.page) || 1), pageSize: PAGE_SIZE }), getMenuContext(),
    tab.status === "PENDING" ? getLatestFailedChange() : undefined,
  ])
  const href = (status: ScheduledStatus, page = 1) => `/meals/scheduled?status=${status}${page > 1 ? `&page=${page}` : ""}`

  return (
    <PageGrid>
      <BackLink href="/meals">Back to meals</BackLink>
      <PageHeader title="Scheduled changes" description="Prices and menus that change by themselves. One that no longer works when its time comes changes nothing, and says why here." />
      <FailedChangeNotice change={failed} />
      <nav aria-label="Changes by status" className="flex flex-wrap gap-1.5">
        {TABS.map((t) => (
          <Link key={t.status} href={href(t.status)} aria-current={t === tab ? "page" : undefined}
            className={cn("rounded-full border px-3 py-1.5 text-xs font-medium transition-colors", t === tab ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}>
            {t.label}
          </Link>
        ))}
      </nav>
      {list.scheduledChanges.length === 0 ? <p className="dash-card p-8 text-center text-sm text-muted-foreground">{tab.empty}</p> : (
        <ul className="dash-card divide-y divide-border p-0">
          {list.scheduledChanges.map((c) => (
            <li key={c.id} className="flex flex-wrap items-center justify-between gap-3 px-5 py-3">
              <div className="min-w-0 flex-1 basis-72">
                <Subject change={c} />
                <p className="text-sm text-muted-foreground">{describeChange(c, context.currency)}</p>
                {c.failure && <p className="mt-1 text-sm text-destructive">Nothing was changed. {c.failure.message}</p>}
              </div>
              {c.status === "PENDING" && <CancelChangeButton changeId={c.id} label="Cancel" />}
            </li>
          ))}
        </ul>
      )}
      <ListPagination page={list.page} pageSize={list.pageSize} total={list.total} buildHref={(page) => href(tab.status, page)} label="changes" />
    </PageGrid>
  )
}

function Subject({ change: { menu, item, outlet } }: { change: ScheduledChange }) {
  return (
    <p className="text-sm font-medium text-foreground">
      <Link href={menu ? `/menus/${menu.id}` : `/meals/${item!.id}`} className="hover:underline">{(menu ?? item)!.name}</Link>{outlet && ` at ${outlet.name}`}
    </p>
  )
}
