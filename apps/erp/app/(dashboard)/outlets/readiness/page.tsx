import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { Power } from "lucide-react"
import { ReadinessPolicies } from "@/components/outlets/ReadinessPolicies"
import { EmptyState } from "@/components/shared/EmptyState"
import { FetchError } from "@/components/shared/FetchError"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { requirementChoices } from "@/lib/documents/choices"
import { cn } from "@/lib/utils"
import { AdminPermissions } from "@repo/types/admin-app"
import type { OutletReadinessPolicyList } from "@repo/types/admin-app"

export const metadata: Metadata = { title: "Outlet Readiness" }

interface Props { searchParams: Promise<{ country?: string }> }

export default async function OutletReadinessPage({ searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_OUTLET_READINESS_READ)) redirect("/overview")

  const [list, countries, { country: asked }] = await Promise.all([
    adminFetch<OutletReadinessPolicyList>("/admin/v1/merchants/readiness-policies", { cache: "no-store" }).catch(() => null),
    adminFetch<{ countries: { id: string; name: string }[] }>("/admin/v1/countries?pageSize=200", { cache: "no-store" }).then((r) => r.countries).catch(() => null),
    searchParams,
  ])
  const country = countries?.find((c) => c.id === asked) ?? countries?.[0]
  const choices = country ? await requirementChoices(country.id) : null

  return (
    <div className="page-content animate-slide-up">
      <div className="flex items-center gap-3">
        <div className="icon-badge icon-badge-primary h-10 w-10"><Power className="h-5 w-5" /></div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Outlet readiness</h1>
          <p className="text-sm text-muted-foreground">What an approved outlet needs before it starts trading, and whether it starts by itself.</p>
        </div>
      </div>

      {!list || !countries ? (
        <FetchError context="readiness policies" message="Reload the page to try again." />
      ) : !country || !choices ? (
        <EmptyState icon={Power} title="No countries" description="Your account covers no country, so there is nothing to set." />
      ) : (
        <>
          <nav aria-label="Country" className="flex flex-wrap gap-2">
            {countries.map((c) => (
              <Link
                key={c.id} href={`/outlets/readiness?country=${c.id}`} aria-current={c.id === country.id ? "page" : undefined}
                className={cn("rounded-full border px-3 py-1.5 text-xs font-medium", c.id === country.id ? "border-primary bg-primary/10 text-foreground" : "border-border text-muted-foreground hover:text-foreground")}
              >
                {c.name}
              </Link>
            ))}
          </nav>
          <ReadinessPolicies
            key={country.id}
            country={{ id: country.id, name: country.name }}
            policies={list.policies.filter((p) => p.countryId === country.id)}
            fallback={list.default}
            choices={choices}
            canManage={session.permissions.includes(AdminPermissions.SETTINGS_OUTLET_READINESS_MANAGE)}
          />
        </>
      )}
    </div>
  )
}
