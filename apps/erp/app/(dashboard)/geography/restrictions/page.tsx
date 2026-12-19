import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { OctagonX, Plus } from "lucide-react"
import { Button } from "@/components/ui/button"
import { EmptyState } from "@/components/shared/EmptyState"
import { getAdminSession } from "@/lib/auth/session"
import { listRestrictions } from "@/lib/geography/restrictions"
import { AdminPermissions } from "@repo/types/admin-app"
import type { GeographicRestrictionList } from "@repo/types/admin-app"
import { DynamicAreaMap } from "@/components/geography/markets/DynamicAreaMap"
import { RestrictionStateBadge } from "@/components/geography/restrictions/RestrictionStateBadge"
import { CATEGORY_LABELS, describeEffects, describeTarget, describeWindow } from "@/components/geography/restrictions/restrictions"

export const metadata: Metadata = { title: "Geographic restrictions" }
export const dynamic = "force-dynamic"

const STATES = ["all", "active", "scheduled", "expired", "lifted"] as const

interface Props { searchParams: Promise<{ state?: string }> }

export default async function RestrictionsPage({ searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_RESTRICTIONS_READ)) redirect("/overview")
  const { state: rawState } = await searchParams
  const state = STATES.includes(rawState as (typeof STATES)[number]) ? rawState! : "all"

  let list: GeographicRestrictionList | null = null
  let failed = false
  try {
    list = await listRestrictions({ state })
  } catch {
    failed = true
  }
  // The server's create rule (the key with a GLOBAL or COUNTRY scope), never
  // the key alone; a failed list offers no action.
  const canWrite = list?.canCreate ?? false
  const items = list?.items ?? []

  return (
    <div className="page-content animate-slide-up">
      <div className="flex flex-wrap items-start justify-between gap-3">
        <div className="flex flex-col gap-1">
          <h1 className="text-2xl font-semibold">Geographic restrictions</h1>
          <p className="text-sm text-muted-foreground">
            Where registration, ordering, delivery or pickup is restricted, now or on a schedule. A restriction only
            ever removes; several together combine. Nothing enforces them yet.
          </p>
        </div>
        {canWrite && (
          <Button asChild><Link href="/geography/restrictions/new"><Plus className="mr-2 h-4 w-4" />New restriction</Link></Button>
        )}
      </div>

      <nav className="flex gap-2 text-sm" aria-label="Filter by state">
        {STATES.map((s) => (
          <Link key={s} href={`/geography/restrictions?state=${s}`}
            className={`rounded-md px-3 py-1 capitalize ${s === state ? "bg-primary/10 font-medium text-primary" : "text-muted-foreground hover:bg-muted"}`}>
            {s}
          </Link>
        ))}
      </nav>

      {failed ? (
        <p className="rounded-md border border-destructive/40 bg-destructive/5 px-3 py-2 text-sm">
          Restrictions could not be loaded. Try again in a moment.
        </p>
      ) : items.length === 0 ? (
        <EmptyState icon={OctagonX} title={state === "all" ? "No restrictions" : `No ${state} restrictions`}
          description={state === "all" ? "Nothing is restricted anywhere." : "Try another filter."}
          {...(canWrite && state === "all" ? { actionLabel: "New restriction", actionHref: "/geography/restrictions/new" } : {})} />
      ) : (
        <div className="grid gap-6 xl:grid-cols-[1fr_1fr]">
          <div className="overflow-hidden rounded-lg border">
            <table className="w-full text-sm">
              <thead className="bg-muted/40 text-left text-xs uppercase text-muted-foreground">
                <tr><th className="px-3 py-2">Restriction</th><th className="px-3 py-2">Blocks</th><th className="px-3 py-2">When</th><th className="px-3 py-2">State</th></tr>
              </thead>
              <tbody className="divide-y">
                {items.map((r) => (
                  <tr key={r.id} className="hover:bg-muted/30 align-top">
                    <td className="px-3 py-2">
                      <Link href={`/geography/restrictions/${r.id}`} className="font-medium hover:underline">{describeTarget(r)}</Link>
                      <div className="text-xs text-muted-foreground">{CATEGORY_LABELS[r.category]} · {r.country.name}</div>
                    </td>
                    <td className="px-3 py-2 text-xs">{describeEffects(r.effects)}</td>
                    <td className="px-3 py-2 text-xs text-muted-foreground">{describeWindow(r)}</td>
                    <td className="px-3 py-2"><RestrictionStateBadge state={r.state} /></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          <DynamicAreaMap context={[]}
            restrictions={items.map((r) => ({ id: r.id, name: describeTarget(r), state: r.state, geometry: r.geometry }))}
            className="h-[480px]" />
        </div>
      )}
    </div>
  )
}
