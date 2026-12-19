import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { MapPinned, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/EmptyState"
import { getAdminSession } from "@/lib/auth/session"
import { listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import { AdminPermissions } from "@repo/types/admin-app"
import type { MarketplaceAreaList } from "@repo/types/admin-app"
import { AreaStateBadge } from "@/components/geography/markets/AreaStateBadge"
import { DynamicAreaMap } from "@/components/geography/markets/DynamicAreaMap"

export const metadata: Metadata = { title: "Marketplace areas" }
export const dynamic = "force-dynamic"

const STATES = ["all", "draft", "authorized", "retired"] as const

interface Props { searchParams: Promise<{ state?: string }> }

export default async function MarketplaceAreasPage({ searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_READ)) redirect("/overview")
  const { state: rawState } = await searchParams
  const state = STATES.includes(rawState as (typeof STATES)[number]) ? rawState! : "all"

  let list: MarketplaceAreaList | null = null
  let failed = false
  try {
    list = await listMarketplaceAreas({ state })
  } catch {
    failed = true
  }
  const items = list?.items ?? []
  // The server's create rule, not the key alone: a MARKET admin holding the
  // write key creates nothing (slice 13). A failed list offers no action.
  const canWrite = list?.canCreate ?? false

  return (
    <div className="page-content animate-slide-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Marketplace areas</h1>
          <p className="text-sm text-muted-foreground">
            Where DailyBread establishes a presence: the markets customers browse. Areas never overlap, in any country.
          </p>
        </div>
        {canWrite && (
          <Button asChild><Link href="/geography/markets/new"><Plus className="mr-2 h-4 w-4" />New area</Link></Button>
        )}
      </div>

      <nav className="flex gap-2 text-sm" aria-label="Filter by state">
        {STATES.map((s) => (
          <Link key={s} href={`/geography/markets?state=${s}`}
            className={`rounded-md px-3 py-1 capitalize ${s === state ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted"}`}>
            {s}
          </Link>
        ))}
      </nav>

      {failed ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
          Marketplace areas could not be loaded. Try again in a moment.
        </p>
      ) : items.length === 0 ? (
        <EmptyState icon={MapPinned} title={state === "all" ? "No marketplace areas yet" : `No ${state} areas`}
          description={state === "all" ? "Draw the first market to start preparing a launch." : "Try another filter."}
          {...(canWrite && state === "all" ? { actionLabel: "New area", actionHref: "/geography/markets/new" } : {})} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr><th className="px-3 py-2">Area</th><th className="px-3 py-2">Country</th><th className="px-3 py-2">State</th><th className="px-3 py-2">Registration</th></tr>
              </thead>
              <tbody className="divide-y">
                {items.map((a) => (
                  <tr key={a.id} className="hover:bg-muted/30">
                    <td className="px-3 py-2">
                      <Link href={`/geography/markets/${a.id}`} className="font-medium hover:underline">{a.name}</Link>
                      <div className="text-xs text-muted-foreground">{a.publicName} · /city/{a.slug}{a.boundaries ? "" : " · no boundary"}</div>
                    </td>
                    <td className="px-3 py-2">{a.country.name}</td>
                    <td className="px-3 py-2"><AreaStateBadge state={a.state} /></td>
                    <td className="px-3 py-2">{a.outletRegistrationEnabled ? "Open" : "Closed"}</td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DynamicAreaMap context={items.map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))} className="h-[480px]" />
        </div>
      )}
    </div>
  )
}
