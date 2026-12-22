import Link from "next/link"
import { Inbox } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { MerchantApplicationStatusBadge } from "@/components/merchants/MerchantApplicationStatusBadge"
import type { QueueParams } from "@/components/review/ReviewQueue"
import { EmptyState } from "@/components/shared/EmptyState"
import { FetchError } from "@/components/shared/FetchError"
import { TablePagination } from "@/components/shared/TablePagination"
import { getInitials } from "@/lib/initials"
import type { ApplicationListResult } from "@/types"

interface Props {
  /** null when the list could not be loaded */
  result   : ApplicationListResult | null
  params   : QueueParams
  basePath?: string
}

const head = "text-xs font-semibold uppercase tracking-wider text-muted-foreground"

export function MerchantApplicationsTable({ result, params, basePath = "/merchants/applications" }: Props) {
  if (!result) return <FetchError context="applications" message="The applications could not be loaded. Reload the page to try again." />
  const { page, search, status, country, queue } = params
  if (result.applications.length === 0) {
    const filtered = search || status || country || queue
    return <EmptyState icon={Inbox} title={filtered ? "No applications match" : "No applications yet"}
      description={filtered ? "Try another search or filter." : "Submitted applications appear here."} />
  }

  return (
    <div className="admin-card overflow-hidden p-0">
      <div className="overflow-x-auto">
        <Table>
          <TableHeader>
            <TableRow className="border-border/60 bg-muted/40 hover:bg-muted/40">
              <TableHead className={`py-3 ${head}`}>Business</TableHead>
              <TableHead className={`hidden sm:table-cell ${head}`}>Type &amp; country</TableHead>
              <TableHead className={head}>Status</TableHead>
              <TableHead className={`hidden md:table-cell ${head}`}>Reviewer</TableHead>
              <TableHead className={`hidden lg:table-cell ${head}`}>Submitted</TableHead>
            </TableRow>
          </TableHeader>
          <TableBody>
            {result.applications.map((app) => (
              <TableRow key={app.id} className="group border-border/50 hover:bg-muted/20">
                <TableCell className="py-3.5">
                  <Link href={`/merchants/applications/${app.id}`} className="flex items-center gap-3">
                    <div className="avatar-circle h-9 w-9 text-xs">{getInitials(app.legalBusinessName ?? "?")}</div>
                    <div className="min-w-0">
                      <p className="truncate font-medium text-foreground transition-colors group-hover:text-primary">{app.legalBusinessName ?? "Unnamed business"}</p>
                      <p className="truncate text-xs text-muted-foreground">{app.businessEmail}</p>
                    </div>
                  </Link>
                </TableCell>
                <TableCell className="hidden sm:table-cell">
                  <p className="text-sm text-foreground">{app.merchantType?.name ?? "—"}</p>
                  <p className="text-xs text-muted-foreground">{app.country?.name ?? "—"}</p>
                </TableCell>
                <TableCell>
                  <div className="flex flex-wrap items-center gap-1.5">
                    <MerchantApplicationStatusBadge status={app.status} />
                    {app.riskLevel === "HIGH" && <span className="badge-danger">High risk</span>}
                    {app.escalatedByAdminId && <span className="badge-warning">Escalated</span>}
                  </div>
                </TableCell>
                <TableCell className="hidden text-sm text-muted-foreground md:table-cell">
                  {app.assignedReviewerId ? app.assignedReviewerName ?? "Assigned" : "Unassigned"}
                </TableCell>
                <TableCell className="hidden text-xs tabular-nums text-muted-foreground lg:table-cell">
                  {app.submittedAt ? new Date(app.submittedAt).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"}
                </TableCell>
              </TableRow>
            ))}
          </TableBody>
        </Table>
      </div>
      <TablePagination total={result.total} page={page} totalPages={result.totalPages} basePath={basePath}
        params={Object.fromEntries(Object.entries({ search, status, country, queue }).filter(([, v]) => v))} itemLabel="applications" />
    </div>
  )
}
