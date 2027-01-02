import type { Metadata } from "next"
import Link from "next/link"
import { redirect } from "next/navigation"
import { ShieldAlert, UserCheck, UserPen, UserPlus, Users } from "lucide-react"
import { AdminPermissions } from "@repo/types/admin-app"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getScopeTier } from "@/lib/auth/scope-tier"
import { CUSTOMER_STATUS } from "@/lib/customers"
import { FetchError } from "@/components/shared/FetchError"
import { TableFilterBar } from "@/components/shared/TableFilterBar"
import { CustomerLookup } from "@/components/customers/CustomerLookup"
import { CustomersTable } from "@/components/customers/CustomersTable"
import type { CustomerList, CustomerStatus, CustomerSummary } from "@/types"

export const metadata: Metadata = { title: "Customers" }

interface PageProps {
  searchParams: Promise<{ page?: string; search?: string; status?: string; name?: string }>
}

/*
 * The customers this admin's area reaches: those who chose a market or
 * have a delivery address in it, and for a global admin everyone. The Go backend decides that before it searches
 * or counts, so every figure here is of the same people.
 */
export default async function CustomersPage({ searchParams }: PageProps) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.CUSTOMERS_PROFILES_READ)) redirect("/overview")

  const sp = await searchParams
  const isGlobal = getScopeTier(session) === "GLOBAL"
  const statuses: CustomerStatus[] = isGlobal ? ["ACTIVE", "SUSPENDED", "DELETED"] : ["ACTIVE", "SUSPENDED"]
  const params = {
    ...(sp.search ? { search: sp.search } : {}),
    ...(statuses.some((s) => s === sp.status) ? { status: sp.status! } : {}),
    ...(sp.name === "incomplete" ? { name: "incomplete" } : {}),
  }
  const qs = new URLSearchParams({ ...params, page: /^[1-9]\d{0,5}$/.test(sp.page ?? "") ? sp.page! : "1", pageSize: "20" })

  const [result, summary] = await Promise.all([
    adminFetch<CustomerList>(`/admin/v1/customers/accounts?${qs}`, { cache: "no-store" }).catch(() => null),
    adminFetch<CustomerSummary>("/admin/v1/customers/summary", { cache: "no-store" }).catch(() => null),
  ])

  const cards = summary && [
    { label: "Active",          count: summary.active,           icon: UserCheck,   badge: "icon-badge-success", href: "/customers?status=ACTIVE" },
    { label: "Suspended",       count: summary.suspended,        icon: ShieldAlert, badge: "icon-badge-warning", href: "/customers?status=SUSPENDED" },
    { label: "Name incomplete", count: summary.nameIncomplete,   icon: UserPen,     badge: "icon-badge-primary", href: "/customers?name=incomplete" },
    { label: "Joined in the last 30 days", count: summary.joinedLast30Days, icon: UserPlus, badge: "icon-badge-primary", href: "/customers" },
  ]

  return (
    <div className="page-content animate-slide-up">
      <div className="flex items-center gap-3">
        <div className="icon-badge icon-badge-primary h-10 w-10"><Users className="h-5 w-5" /></div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Customers</h1>
          <p className="text-sm text-muted-foreground">
            {isGlobal ? "Everyone with a customer account." : "Customers who chose a market, or have a delivery address, in the area you cover."}
          </p>
        </div>
      </div>

      {cards ? (
        <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-4">
          {cards.map(({ label, count, icon: Icon, badge, href }) => (
            <Link key={label} href={href} className="stat-card">
              <div className={`icon-badge h-12 w-12 ${badge}`}><Icon className="h-5 w-5" /></div>
              <div>
                <p className="stat-card-value">{count.toLocaleString()}</p>
                <p className="stat-card-label">{label}</p>
              </div>
            </Link>
          ))}
        </div>
      ) : <FetchError context="the customer figures" message="Reload the page to try again." />}

      {!!summary?.signInRemovalsPending && (
        <p role="status" className="admin-card text-sm text-muted-foreground">
          {summary.signInRemovalsPending === 1
            ? "1 closed account still has its sign-in at Clerk."
            : `${summary.signInRemovalsPending.toLocaleString()} closed accounts still have their sign-ins at Clerk.`}
          {" "}Deleting them is retried automatically; none of them can be used. If this stays, tell an engineer.
        </p>
      )}

      {!!summary?.signInRemovalsFailed && (
        <p role="alert" className="admin-card text-sm text-destructive">
          {summary.signInRemovalsFailed === 1
            ? "1 closed account's sign-in could not be deleted at Clerk and is no longer retried."
            : `${summary.signInRemovalsFailed.toLocaleString()} closed accounts' sign-ins could not be deleted at Clerk and are no longer retried.`}
          {" "}Tell an engineer. None of them can be used.
        </p>
      )}

      <CustomerLookup />

      <TableFilterBar
        searchPlaceholder="Search name, email or phone…"
        defaultSearch={sp.search ?? ""}
        statusOptions={[{ value: "all", label: "All" }, ...statuses.map((s) => ({ value: s, label: CUSTOMER_STATUS[s].label, dot: CUSTOMER_STATUS[s].dot }))]}
        defaultStatus={params.status ?? ""}
        extraFilters={[{ name: "name", label: "Name", allLabel: "Any name", options: [{ value: "incomplete", label: "Incomplete" }], defaultValue: params.name ?? "" }]}
      />

      {result
        ? <CustomersTable result={result} params={params} />
        : <FetchError context="customers" message="Reload the page to try again." />}
    </div>
  )
}
