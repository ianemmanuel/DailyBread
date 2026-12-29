import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import Link from "next/link"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { HistoryEvents } from "@/components/meals/HistoryEvents"
import { HISTORY_KIND, timeText } from "@/components/meals/history-words"
import { BackButton } from "@/components/shared/BackButton"
import { TablePagination } from "@/components/shared/TablePagination"
import { AdminPermissions } from "@repo/types/admin-app"
import { HISTORY_KINDS, type History, type HistoryKind } from "@/types"

export const metadata: Metadata = { title: "History" }

interface Props {
  params      : Promise<{ kind: string; id: string }>
  searchParams: Promise<{ page?: string }>
}

/** What happened to one item, listing, menu, option group or add-on. Read only. */
export default async function HistoryDetailPage({ params, searchParams }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)) redirect("/overview")
  const [{ kind, id }, { page = "1" }] = await Promise.all([params, searchParams])
  if (!HISTORY_KINDS.includes(kind as HistoryKind)) notFound()

  let history: History
  try {
    history = await adminFetch<History>(`/admin/v1/catalogue/history/${kind}/${encodeURIComponent(id)}?${new URLSearchParams({ page })}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }
  const { subject: s, events, total } = history

  return (
    <div className="page-content animate-slide-up">
      <div>
        <BackButton href={`/meals/history/${kind}`}>Back to {HISTORY_KIND[kind as HistoryKind].title.toLowerCase()}</BackButton>
        <h1 className="mt-3 font-display text-2xl font-semibold tracking-tight text-foreground">{s.name}</h1>
        <p className="text-sm text-muted-foreground">
          {s.outlet && <><Link href={`/outlets/${s.outlet.id}`} className="text-primary hover:underline">{s.outlet.name}</Link> · </>}
          <Link href={`/merchants/accounts/${s.merchant.id}`} className="text-primary hover:underline">{s.merchant.legalBusinessName}</Link>
          {" · "}Created {timeText(s.createdAt)}
        </p>
        {s.removedAt && <p className="mt-1 text-sm text-foreground">No longer there since {timeText(s.removedAt)}.</p>}
      </div>
      {events.length === 0
        ? <div className="admin-card text-sm text-muted-foreground">{total === 0 ? "Nothing has been recorded about this yet." : "There is nothing on this page."}</div>
        : <HistoryEvents history={history} />}
      <TablePagination total={total} page={history.page} totalPages={history.totalPages} basePath={`/meals/history/${kind}/${s.id}`} itemLabel="events" />
    </div>
  )
}
