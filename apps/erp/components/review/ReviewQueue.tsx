import Link from "next/link"
import { AlertTriangle, CheckCircle, Clock, FileDown, FileText, XCircle } from "lucide-react"
import { QueueDot } from "@/components/shared/QueueDot"
import type { FilterStatusOption } from "@/components/shared/TableFilterBar"

// Both application queues. A draft is never listed: it is the applicant's own.
export const REVIEW_STATUS_OPTIONS: FilterStatusOption[] = [
  { value: "all",            label: "All statuses",   dot: "bg-muted-foreground/40" },
  { value: "SUBMITTED",      label: "Submitted",      dot: "bg-info" },
  { value: "UNDER_REVIEW",   label: "Under Review",   dot: "bg-warning" },
  { value: "NEEDS_REVISION", label: "Needs Revision", dot: "bg-warning" },
  { value: "APPROVED",       label: "Approved",       dot: "bg-success" },
  { value: "REJECTED",       label: "Rejected",       dot: "bg-destructive" },
  { value: "WITHDRAWN",      label: "Withdrawn",      dot: "bg-muted-foreground" },
]

const CARDS = [
  { status: "SUBMITTED",      label: "Submitted",      icon: FileText,      badge: "icon-badge-info" },
  { status: "UNDER_REVIEW",   label: "Under Review",   icon: Clock,         badge: "icon-badge-warning" },
  { status: "NEEDS_REVISION", label: "Needs Revision", icon: AlertTriangle, badge: "icon-badge-warning" },
  { status: "APPROVED",       label: "Approved",       icon: CheckCircle,   badge: "icon-badge-success" },
  { status: "REJECTED",       label: "Rejected",       icon: XCircle,       badge: "icon-badge-danger" },
]

const QUEUES = [
  { value: "",           label: "All" },
  { value: "mine",       label: "Mine" },
  { value: "unassigned", label: "Unassigned" },
  { value: "escalated",  label: "Escalated" },
  { value: "high_risk",  label: "High risk" },
]

export interface QueueParams { page: string; search: string; status: string; country: string; queue: string }

type RawParams = Partial<Record<keyof QueueParams, string>>

export function readQueueParams(p: RawParams): QueueParams {
  return { page: p.page ?? "1", search: p.search ?? "", status: p.status === "all" ? "" : p.status ?? "", country: p.country ?? "", queue: p.queue ?? "" }
}

/** The backend's query for a queue page. It orders the queue itself: what waits for us first, oldest first. */
export function queueQuery({ page, search, status, country, queue }: QueueParams): string {
  return new URLSearchParams({
    page, pageSize: "20",
    ...(search  ? { search }               : {}),
    ...(status  ? { status }               : {}),
    ...(country ? { countrySlug: country } : {}),
    ...(queue   ? { queue }                : {}),
  }).toString()
}

export type QueueCounts = Record<string, number | null>

/** A total per status card and per dotted queue; a count that failed is null, never 0. */
export async function loadQueueCounts(count: (qs: string) => Promise<number>, { country, queue }: QueueParams): Promise<QueueCounts> {
  const scope = { pageSize: "1", ...(country ? { countrySlug: country } : {}) }
  const one = async (extra: Record<string, string>) => count(new URLSearchParams({ ...scope, ...extra }).toString()).catch(() => null)
  const keys = [...CARDS.map((c) => c.status), "unassigned", "escalated", "high_risk"]
  const totals = await Promise.all(keys.map((k, i) => (i < CARDS.length ? one({ status: k, ...(queue ? { queue } : {}) }) : one({ queue: k }))))
  return Object.fromEntries(keys.map((k, i) => [k, totals[i] ?? null]))
}

const href = (base: string, p: Partial<QueueParams>) => {
  const qs = new URLSearchParams(Object.entries(p).filter(([, v]) => v) as [string, string][]).toString()
  return qs ? `${base}?${qs}` : base
}

export function ReviewQueueControls({ basePath, params, counts, showQueues }: {
  basePath: string; params: QueueParams; counts: QueueCounts; showQueues: boolean
}) {
  const { status, country, queue } = params
  return (
    <>
      {showQueues && (
        <div className="flex w-fit flex-wrap items-center gap-1.5 rounded-full border border-border/70 bg-muted/30 p-1">
          {QUEUES.map(({ value, label }) => (
            <Link key={value || "all"} href={href(basePath, { status, country, queue: value })} aria-current={queue === value ? "page" : undefined}
              className={`inline-flex items-center rounded-full px-3.5 py-1.5 text-xs font-medium transition-colors ${
                queue === value ? "bg-card text-foreground shadow-[var(--shadow-xs)]" : "text-muted-foreground hover:text-foreground"}`}>
              {label}
              <QueueDot show={(counts[value] ?? 0) > 0} />
            </Link>
          ))}
        </div>
      )}
      <div className="grid gap-3 sm:grid-cols-2 lg:grid-cols-3 xl:grid-cols-5">
        {CARDS.map(({ status: s, label, icon: Icon, badge }) => (
          <Link key={s} href={href(basePath, { status: s, country, queue })} className={`stat-card ${status === s ? "border-primary/50" : ""}`}>
            <div className={`icon-badge h-12 w-12 ${badge}`}><Icon className="h-5 w-5" /></div>
            <div>
              <p className="stat-card-value">{counts[s] ?? "–"}</p>
              <p className="stat-card-label">{label}</p>
            </div>
          </Link>
        ))}
      </div>
    </>
  )
}

export function ExportLink({ href: to }: { href: string }) {
  return (
    <a href={to} className="inline-flex items-center gap-1.5 rounded-full border border-border/80 bg-card px-3.5 py-2 text-xs font-medium text-foreground shadow-[var(--shadow-xs)] transition-colors hover:border-primary/40 hover:text-primary">
      <FileDown className="h-3.5 w-3.5" />Export CSV
    </a>
  )
}
