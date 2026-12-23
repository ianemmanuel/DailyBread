import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import Link from "next/link"
import { ShieldCheck } from "lucide-react"
import { Table, TableBody, TableCell, TableHead, TableHeader, TableRow } from "@/components/ui/table"
import { BackButton } from "@/components/shared/BackButton"
import { EmptyState } from "@/components/shared/EmptyState"
import { ClaimAllCases } from "@/components/merchants/ClaimAllCases"
import { ComplianceIssueActions } from "@/components/merchants/ComplianceIssueActions"
import { ComplianceIssueBadge } from "@/components/merchants/ComplianceIssueBadge"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { ACTION_LABEL, SEVERITY_CLASS, SEVERITY_LABEL, calendarDay, moment, shortDay } from "@/lib/documents/labels"
import { getInitials } from "@/lib/initials"
import { AdminPermissions } from "@repo/types/admin-app"
import type { ComplianceIssueItem, MerchantComplianceDetail } from "@/types"

export const metadata: Metadata = { title: "Merchant Compliance" }

interface Props { params: Promise<{ merchantId: string }> }

const head = "text-xs uppercase tracking-wide"

/**
 * One merchant's compliance: its own cases and its outlets', the waivers given
 * and what was resolved. Each action comes from the case's own capabilities.
 */
export default async function MerchantComplianceDetailPage({ params }: Props) {
  const { merchantId } = await params
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_COMPLIANCE_READ)) redirect("/merchants")

  let detail: MerchantComplianceDetail
  try {
    detail = await adminFetch<MerchantComplianceDetail>(`/admin/v1/merchants/compliance/merchant/${merchantId}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const { merchant, issues, resolved, waivers } = detail
  const open = issues.filter((i) => i.issueStatus !== "WAIVED")

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/merchants/compliance">Back to Compliance</BackButton>

      <div className="admin-card flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="avatar-circle h-14 w-14 shrink-0 text-lg">{getInitials(merchant.legalBusinessName)}</div>
          <div>
            <h1 className="font-display text-xl font-semibold text-foreground">{merchant.legalBusinessName}</h1>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className="badge-neutral">{open.length} open issue{open.length === 1 ? "" : "s"}</span>
            </div>
            <Link href={`/merchants/accounts/${merchant.id}`} className="view-all-link mt-2 inline-block text-xs">View merchant account →</Link>
          </div>
        </div>
        {issues.some((i) => i.capabilities.canClaim) && <ClaimAllCases merchantId={merchant.id} />}
      </div>

      {issues.length === 0 ? (
        <EmptyState icon={ShieldCheck} title="No open compliance issues" description="Every document this merchant and its outlets are asked for is in order." />
      ) : (
        <div className="admin-card overflow-hidden p-0">
          <div className="border-b border-border/60 px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">Issues ({issues.length})</h2>
          </div>
          <div className="overflow-x-auto">
            <Table>
              <TableHeader>
                <TableRow className="bg-muted/30 hover:bg-muted/30">
                  <TableHead className={head}>Document</TableHead>
                  <TableHead className={head}>Status</TableHead>
                  <TableHead className={`hidden md:table-cell ${head}`}>Severity</TableHead>
                  <TableHead className={`hidden lg:table-cell ${head}`}>Handled by</TableHead>
                  <TableHead className={`text-right ${head}`}>Actions</TableHead>
                </TableRow>
              </TableHeader>
              <TableBody>{issues.map((issue) => <IssueRow key={issue.id} issue={issue} />)}</TableBody>
            </Table>
          </div>
        </div>
      )}

      {waivers.length > 0 && (
        <div className="admin-card space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Waivers</h2>
          <ul className="space-y-2">
            {waivers.map((w) => (
              <li key={w.id} className="rounded-xl border border-border px-3.5 py-2.5 text-xs text-muted-foreground">
                <p className="text-sm font-medium text-foreground">{w.documentType.name} · {w.outlet?.name ?? "the merchant"}</p>
                <p className="mt-0.5 text-foreground">{w.reason}</p>
                <p className="mt-0.5">
                  Given by {w.grantedByName ?? "an admin"} on {shortDay(w.createdAt)}, until {moment(w.expiresAt)}
                  {w.revokedAt && `. Ended early by ${w.revokedByName ?? "an admin"} on ${shortDay(w.revokedAt)}${w.revokedReason ? `: ${w.revokedReason}` : ""}`}
                </p>
              </li>
            ))}
          </ul>
        </div>
      )}

      {resolved.length > 0 && (
        <div className="admin-card space-y-3">
          <h2 className="text-sm font-semibold text-foreground">Resolved</h2>
          <ul className="space-y-1.5">
            {resolved.map((r) => (
              <li key={r.id} className="flex flex-wrap items-baseline justify-between gap-2 text-xs text-muted-foreground">
                <span className="text-sm text-foreground">{r.documentType.name} · {r.outlet?.name ?? "the merchant"}</span>
                <span>{r.resolutionNote ? `${r.resolutionNote} · ` : ""}{shortDay(r.resolvedAt)}</span>
              </li>
            ))}
          </ul>
        </div>
      )}
    </div>
  )
}

function IssueRow({ issue }: { issue: ComplianceIssueItem }) {
  const c = issue.case
  const held = c?.assignedReviewerId ? c.assignedReviewerName ?? "An admin" : "Nobody yet"
  return (
    <TableRow className="align-top hover:bg-muted/10">
      <TableCell>
        <p className="font-medium text-foreground">{issue.documentType.name}</p>
        <p className="text-xs text-muted-foreground">
          {issue.outlet
            ? <Link href={`/outlets/${issue.outlet.id}`} className="hover:text-primary hover:underline">{issue.outlet.name}</Link>
            : "The merchant"}
          {issue.expiryDate && ` · ${issue.issueStatus === "EXPIRING_SOON" ? "expires" : "valid until"} ${calendarDay(issue.expiryDate)}`}
        </p>
      </TableCell>
      <TableCell>
        <ComplianceIssueBadge issue={issue} />
        {issue.issueStatus !== "WAIVED" && issue.deadline && !issue.blocking && (
          <p className="mt-1 text-xs text-muted-foreground">{ACTION_LABEL[issue.enforcementAction]} from {shortDay(issue.deadline)}</p>
        )}
        {issue.waiver?.expiresAt && issue.issueStatus === "WAIVED" && <p className="mt-1 text-xs text-muted-foreground">Until {moment(issue.waiver.expiresAt)}</p>}
      </TableCell>
      <TableCell className="hidden md:table-cell"><span className={SEVERITY_CLASS[issue.severity]}>{SEVERITY_LABEL[issue.severity]}</span></TableCell>
      <TableCell className="hidden text-xs text-muted-foreground lg:table-cell">
        <p>{held}</p>
        {c?.escalatedByAdminId && <p className="text-destructive">Escalated{c.escalatedByAdminName ? ` by ${c.escalatedByAdminName}` : ""}{c.escalationReason ? `: ${c.escalationReason}` : ""}</p>}
        {c?.lastNotifiedAt && <p>Reminded {shortDay(c.lastNotifiedAt)}</p>}
      </TableCell>
      <TableCell className="text-right"><ComplianceIssueActions issue={issue} /></TableCell>
    </TableRow>
  )
}
