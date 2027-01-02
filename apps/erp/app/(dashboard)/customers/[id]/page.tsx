import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { AdminPermissions } from "@repo/types/admin-app"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getScopeTier } from "@/lib/auth/scope-tier"
import { closedHow, customerTitle, eventActor, eventTitle, SIGN_IN_REMOVAL } from "@/lib/customers"
import { BackButton } from "@/components/shared/BackButton"
import { FetchError } from "@/components/shared/FetchError"
import { TablePagination } from "@/components/shared/TablePagination"
import { CloseCustomer } from "@/components/customers/CloseCustomer"
import { CustomerActions } from "@/components/customers/CustomerActions"
import { CustomerStatusBadge } from "@/components/customers/CustomerStatusBadge"
import type { CustomerDetail, CustomerHistory, RelatedCustomer } from "@/types"

export const metadata: Metadata = { title: "Customer" }

interface Props { params: Promise<{ id: string }>; searchParams: Promise<{ page?: string }> }

const when = (iso: string) => new Date(iso).toLocaleString()

function Related({ customer: r }: { customer: RelatedCustomer }) {
  return (
    <Link href={`/customers/${r.id}`} className="inline-flex items-center gap-2 text-sm text-primary hover:underline">
      Account from {new Date(r.createdAt).toLocaleDateString()} <CustomerStatusBadge status={r.status} />
    </Link>
  )
}

export default async function CustomerPage({ params, searchParams }: Props) {
  const [{ id }, sp, session] = await Promise.all([params, searchParams, getAdminSession()])
  if (!session.permissions.includes(AdminPermissions.CUSTOMERS_PROFILES_READ)) redirect("/overview")

  const path = `/admin/v1/customers/accounts/${encodeURIComponent(id)}`
  const page = /^[1-9]\d{0,5}$/.test(sp.page ?? "") ? sp.page! : "1"
  const [c, history] = await Promise.all([
    adminFetch<CustomerDetail>(path, { cache: "no-store" }).catch((err) => {
      // Not there, or not in this admin's area: the backend does not say which.
      if (err instanceof ApiCallError && err.status === 404) return null
      throw err
    }),
    adminFetch<CustomerHistory>(`${path}/history?page=${page}&pageSize=20`, { cache: "no-store" }).catch(() => null),
  ])
  if (!c) notFound()

  const deleted = c.status === "DELETED"
  // The server answers for the admin's own area only, so the figures say so.
  const within = getScopeTier(session) === "GLOBAL" ? "" : " in your area"
  const details: [string, string][] = [
    ["Joined", when(c.createdAt)],
    ["Last changed", when(c.updatedAt)],
  ]
  // Of a deleted account there is nothing else: a dash would read as never given.
  if (!deleted) {
    details.unshift(
      ["First name", c.firstName ?? "—"],
      ["Last name", c.lastName ?? "—"],
      ...(c.fullName && !c.nameComplete ? [["Name as first given", c.fullName] as [string, string]] : []),
      ["Email", `${c.email} (${c.emailVerified ? "verified" : "not verified"})`],
      ["Phone", c.phone ? `${c.phone} (not verified)` : "—"],
    )
    details.push(
      [`Markets${within}`, c.markets.map((m) => m.name).join(", ") || "—"],
      [`Saved addresses${within}`, String(c.savedAddressCount)],
    )
  }

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/customers">Customers</BackButton>

      <div className="flex flex-wrap items-start justify-between gap-4">
        <div className="min-w-0">
          <div className="flex flex-wrap items-center gap-3">
            <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">{customerTitle(c)}</h1>
            <CustomerStatusBadge status={c.status} />
          </div>
          <p className="mt-1 text-sm text-muted-foreground">
            {c.email ?? (c.holdsBackNewAccounts
              ? "Their name, phone, addresses and markets were erased. Their email is kept only to hold back new accounts, until that is lifted."
              : "Their name, email, phone, addresses and markets were erased.")}
          </p>
        </div>
        <div className="flex flex-wrap gap-2">
          <CustomerActions customer={c} />
          <CloseCustomer customer={c} />
        </div>
      </div>

      {!c.nameComplete && c.status === "ACTIVE" && (
        <p className="admin-card text-sm text-muted-foreground">
          Their name is incomplete. Only the customer can complete it, from their account page; nothing is held up by it.
        </p>
      )}

      {(c.status !== "ACTIVE" || c.holdsBackNewAccounts || c.recreatedFrom || c.recreatedAs.length > 0) && (
        <section className="admin-card space-y-3" aria-labelledby="standing-title">
          <h2 id="standing-title" className="text-sm font-semibold text-foreground">Standing</h2>
          {deleted && (
            <p className="text-sm text-foreground">
              {closedHow(c.closure?.cause ?? null)}{c.deletedAt && `, ${when(c.deletedAt)}`}.
            </p>
          )}
          {c.closure?.cause === "SUPPORT" && (
            <div>
              <p className="text-xs text-muted-foreground">Reason (internal), given by {c.closure.closedBy ?? "a former admin"}</p>
              <p className="whitespace-pre-wrap text-sm text-foreground">{c.closure.reason ?? "—"}</p>
            </div>
          )}
          {c.closure && (
            <div>
              <p className="text-xs text-muted-foreground">Their sign-in</p>
              <p className={`text-sm ${c.closure.signIn === "FAILED" ? "text-destructive" : "text-foreground"}`}>{SIGN_IN_REMOVAL[c.closure.signIn]}</p>
            </div>
          )}
          {c.suspendedAt && <p className="text-sm text-foreground">Suspended {when(c.suspendedAt)}.</p>}
          {c.suspensionReason && (
            <div>
              <p className="text-xs text-muted-foreground">{deleted ? "Reason for the suspension" : "Reason"} (internal: the customer is not told it)</p>
              <p className="whitespace-pre-wrap text-sm text-foreground">{c.suspensionReason}</p>
            </div>
          )}
          {c.holdsBackNewAccounts && (
            <p className="text-sm text-muted-foreground">A new account that verifies {deleted ? "the email it had" : "this email"} starts suspended, until it is reviewed.</p>
          )}
          {c.recreatedFrom && (
            <div>
              <p className="text-xs text-muted-foreground">Has the same verified email as</p>
              <Related customer={c.recreatedFrom} />
            </div>
          )}
          {c.recreatedAs.length > 0 && (
            <div>
              <p className="text-xs text-muted-foreground">Came back as</p>
              <ul className="space-y-1">{c.recreatedAs.map((r) => <li key={r.id}><Related customer={r} /></li>)}</ul>
            </div>
          )}
        </section>
      )}

      <section className="admin-card" aria-labelledby="details-title">
        <h2 id="details-title" className="mb-3 text-sm font-semibold text-foreground">Details</h2>
        <dl className="grid gap-x-6 gap-y-3 sm:grid-cols-2">
          {details.map(([label, value]) => (
            <div key={label}>
              <dt className="text-xs text-muted-foreground">{label}</dt>
              <dd className="break-words text-sm text-foreground">{value}</dd>
            </div>
          ))}
        </dl>
      </section>

      <section className="space-y-3" aria-labelledby="history-title">
        <h2 id="history-title" className="text-sm font-semibold text-foreground">History</h2>
        {!history ? <FetchError context="the history" message="Reload the page to try again." />
          : history.events.length === 0 ? <p className="admin-card text-sm text-muted-foreground">Nothing recorded yet.</p>
          : (
            <div className="admin-card overflow-hidden p-0">
              <ul className="divide-y divide-border/60">
                {history.events.map((e) => (
                  <li key={e.id} className="space-y-0.5 px-4 py-3">
                    <p className="text-sm font-medium text-foreground">{eventTitle(e)}</p>
                    {e.reason && <p className="whitespace-pre-wrap text-sm text-muted-foreground">{e.reason}</p>}
                    <p className="text-xs text-muted-foreground">{eventActor(e.actor)} · {when(e.createdAt)}</p>
                  </li>
                ))}
              </ul>
              <TablePagination total={history.total} page={history.page} totalPages={history.totalPages}
                basePath={`/customers/${c.id}`} itemLabel="events" />
            </div>
          )}
      </section>
    </div>
  )
}
