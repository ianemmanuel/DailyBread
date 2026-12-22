import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import { FileText, AlertTriangle, ShieldCheck, MapPin, Store, Wallet, TrendingUp, TrendingDown } from "lucide-react"
import {
  Table,
  TableBody,
  TableCell,
  TableHead,
  TableHeader,
  TableRow,
} from "@/components/ui/table"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession }     from "@/lib/auth/session"
import { getInitials }         from "@/lib/initials"
import { DocumentsSection }    from "@/components/merchants/DocumentsSection"
import { MerchantAccountActions } from "@/components/merchants/MerchantAccountActions"
import { MerchantOutletsMap }    from "@/components/merchants/MerchantOutletsMap"
import { RevenueAreaChart }    from "@/components/countries/RevenueAreaChart"
import { EmptyState }          from "@/components/shared/EmptyState"
import { ComplianceIssueBadge } from "@/components/merchants/ComplianceIssueBadge"
import { MerchantPayoutAccountsSection } from "@/components/merchants/MerchantPayoutAccountsSection"
import { MerchantCommissionRateSection } from "@/components/merchants/MerchantCommissionRateSection"
import { MerchantReadinessCard } from "@/components/merchants/MerchantReadinessCard"
import { LogAppealDialog }     from "@/components/merchants/LogAppealDialog"
import { getMockMerchantRevenue, getMockMerchantRevenueSeries, getMockOutletRevenue, formatMockCurrency } from "@/lib/mock/merchant-revenue"
import { AdminPermissions } from "@repo/types/admin-app"
import type { ComplianceIssueItem, CommissionRateHistoryEntry } from "@/types"

export const metadata: Metadata = { title: "Merchant Account" }

interface Props { params: Promise<{ id: string }> }

function StatusBadge({ status }: { status: string }) {
  const cls: Record<string, string> = {
    ACTIVE   : "badge-success",
    SUSPENDED: "badge-warning",
    BANNED   : "badge-danger",
  }
  const label: Record<string, string> = {
    ACTIVE   : "Active",
    SUSPENDED: "Suspended",
    BANNED   : "Banned",
  }
  return <span className={cls[status] ?? "badge-neutral"}>{label[status] ?? status}</span>
}

export default async function MerchantAccountDetailPage({ params }: Props) {
  const { id }    = await params
  const session   = await getAdminSession()

  if (!session.permissions.includes(AdminPermissions.MERCHANTS_ACCOUNTS_READ)) redirect("/merchants")

  // The merchant's own data is the Go backend's; its documents, compliance
  // issues and payout accounts (Compliance and Finance) are the Express
  // backend's. One page, two reads, merged: the shape the page always saw.
  let account: any
  try {
    const next = { revalidate: 60, tags: [`merchant-account-${id}`] }
    const [own, operations] = await Promise.all([
      adminFetch<any>(`/admin/v1/merchants/accounts/${id}`, { next }),
      adminFetch<{ documents: unknown[]; payoutAccounts: unknown[]; compliance: unknown }>(`/admin/v1/merchants/accounts/${id}/operations`, { next }),
    ])
    account = { ...own, ...operations }
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const canSuspend   = session.permissions.includes(AdminPermissions.MERCHANTS_ACCOUNTS_SUSPEND)
  const canReinstate = session.permissions.includes(AdminPermissions.MERCHANTS_ACCOUNTS_REINSTATE)
  const canBan       = session.permissions.includes(AdminPermissions.MERCHANTS_ACCOUNTS_BAN)
  const canManagePayouts = session.permissions.includes(AdminPermissions.MERCHANTS_PAYOUT_ACCOUNTS_MANAGE)
  const canManageCommission = session.permissions.includes(AdminPermissions.MERCHANTS_ACCOUNTS_COMMISSION_MANAGE)
  // Roadmap VM-P1-04 (CLAUDE.md) — log a formal appeal against a ban or suspension.
  const canLogAppeal = session.permissions.includes(AdminPermissions.MERCHANTS_APPEALS_MANAGE)
  // The link vanishes rather than render-then-403; the meals API enforces it.
  const canReadMeals = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)
  const commissionHistory = canManageCommission
    ? await adminFetch<CommissionRateHistoryEntry[]>(`/admin/v1/merchants/accounts/${id}/commission-rate/history`, {
        next: { revalidate: 60, tags: [`merchant-account-${id}-commission`] },
      }).catch(() => [])
    : []
  // A ban is the merchant's terminal status (merchant PLAN 1.6); a person-level
  // ban recorded before it is still shown.
  const accountBan   = account as { status: string; banReason?: string | null; bannedAt?: string | null; identityReleasedAt?: string | null }
  const isBanned     = accountBan.status === "BANNED" || (account.user?.isBanned ?? false)
  const banReason    = accountBan.banReason ?? account.user?.banReason ?? null
  const bannedAt     = accountBan.bannedAt ?? account.user?.bannedAt ?? null
  const ownerName   = `${account.ownerFirstName ?? ""} ${account.ownerLastName ?? ""}`.trim() || "—"

  const businessFields: [string, string][] = [
    ["Business phone", account.businessPhone ?? "—"],
    ["Reg. number",    account.companyRegNumber ?? "—"],
    ["Tax ID",         account.taxRegistrationNumber ?? "—"],
    ["Address",        account.businessAddress ?? "—"],
  ]

  const ownerFields: [string, string][] = [
    ["Owner",       ownerName],
    ["Owner email", account.ownerEmail ?? "—"],
    ["Owner phone", account.ownerPhone ?? "—"],
  ]

  // STATIC — no Orders/Payments model exists yet, see lib/mock/merchant-revenue.ts.
  // A merchant's own revenue trend, aggregated across all its outlets.
  const outlets: {
    id: string; name: string; adminStatus: string; reviewStatus: string
    latitude: number; longitude: number; city: { id: string; name: string } | null
  }[] = account.outlets ?? []
  const mappableOutlets = outlets.filter((o) => o.latitude != null && o.longitude != null)
  const revenue = getMockMerchantRevenue(account.id)
  const revenueSeries = getMockMerchantRevenueSeries(account.id)
  const outletsByRevenue = [...outlets]
    .map((o) => ({ ...o, mockRevenue: getMockOutletRevenue(o.id) }))
    .sort((a, b) => b.mockRevenue.revenue - a.mockRevenue.revenue)

  return (
    <div className="page-content animate-slide-up">

      <BackButton href="/merchants/accounts">Back to Accounts</BackButton>

      {/* Application history — the merchant account's originating application
          is already loaded server-side (account.application, included by
          getMerchantAccount); this just links to its existing review page
          rather than duplicating any application data here. */}
      {account.application?.id && (
        <Link
          href={`/merchants/applications/${account.application.id}`}
          className="inline-flex w-fit items-center gap-1.5 text-sm text-primary hover:underline"
        >
          <FileText className="h-3.5 w-3.5" />
          View original application
        </Link>
      )}

      {/* Header card */}
      <div className="admin-card flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="avatar-circle h-14 w-14 shrink-0 text-lg">
            {getInitials(account.legalBusinessName)}
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-foreground">
              {account.legalBusinessName}
            </h1>
            <p className="text-sm text-muted-foreground">{account.businessEmail}</p>
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <StatusBadge status={isBanned ? "BANNED" : account.status} />
              {account.merchantType?.name && <span className="badge-neutral">{account.merchantType.name}</span>}
              {account.country?.name && <span className="badge-neutral">{account.country.name}</span>}
              <span className="badge-neutral">
                {account._count?.outlets ?? 0} outlet{(account._count?.outlets ?? 0) === 1 ? "" : "s"}
              </span>
            </div>
          </div>
        </div>

        <div className="flex flex-col items-start gap-3 sm:items-end">
          <div className="text-left sm:text-right">
            <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">Joined</p>
            <p className="mt-0.5 text-sm font-medium text-foreground">
              {new Date(account.createdAt).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
            </p>
          </div>
          <MerchantAccountActions
            merchantId={id}
            currentStatus={account.status}
            isBanned={isBanned}
            canSuspend={canSuspend}
            canReinstate={canReinstate}
            canBan={canBan}
          />
        </div>
      </div>

      {/* Ban notice — terminal, takes precedence over suspension */}
      {isBanned && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
          <p className="text-sm font-semibold text-destructive">Banned</p>
          <p className="mt-0.5 text-sm text-foreground">{banReason ?? "No reason on record"}</p>
          {bannedAt && (
            <p className="mt-1 text-xs text-muted-foreground">
              Since {new Date(bannedAt).toLocaleDateString()}
            </p>
          )}
          {accountBan.identityReleasedAt && (
            <p className="mt-2 text-sm text-foreground">
              An appeal overturned this ban on {new Date(accountBan.identityReleasedAt).toLocaleDateString()}. This merchant stays
              banned; the business can apply again as a new merchant with its original login, email and phone.
            </p>
          )}
          {canLogAppeal && !accountBan.identityReleasedAt && (
            <div className="pt-2">
              <LogAppealDialog subjectType="ACCOUNT_BAN" merchantId={id} />
            </div>
          )}
        </div>
      )}

      {/* Suspension notice */}
      {!isBanned && account.suspensionReason && account.status !== "ACTIVE" && (
        <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <p className="text-sm font-semibold text-warning">Suspended</p>
          <p className="mt-0.5 text-sm text-foreground">{account.suspensionReason}</p>
          {account.suspendedAt && (
            <p className="mt-1 text-xs text-muted-foreground">
              Since {new Date(account.suspendedAt).toLocaleDateString()}
            </p>
          )}
          {canLogAppeal && (
            <div className="pt-2">
              <LogAppealDialog subjectType="ACCOUNT_SUSPENSION" merchantId={id} />
            </div>
          )}
        </div>
      )}

      {/* Selling readiness — the authoritative getMerchantGoLiveStatus, computed
          server-side in getMerchantAccount. Read-only: an admin doesn't resolve
          these (the merchant does), this just shows where the merchant stands. */}
      {account.goLiveStatus && <MerchantReadinessCard status={account.goLiveStatus} />}

      {/* Compliance — document expiry + missing-document visibility. Data
          comes pre-computed from getMerchantAccount (account.compliance,
          only present at all if the viewer holds MERCHANTS_COMPLIANCE_READ);
          this only renders it. Actions (waive/notify/claim/escalate) stay
          centralized on /merchants/compliance rather than duplicated here —
          this section is read + link-out only. */}
      {account.compliance && (
        <div
          className={[
            "rounded-2xl border px-5 py-4",
            account.compliance.hasIssues ? "border-warning/30 bg-warning-bg" : "border-border/60 bg-muted/20",
          ].join(" ")}
        >
          <div className="flex items-center gap-2">
            {account.compliance.hasIssues
              ? <AlertTriangle className="h-4 w-4 shrink-0 text-warning" />
              : <ShieldCheck className="h-4 w-4 shrink-0 text-muted-foreground" />}
            <p className="text-sm font-semibold text-foreground">Compliance</p>
          </div>
          {account.compliance.hasIssues ? (
            <>
              <p className="mt-0.5 text-sm text-foreground">
                {[
                  account.compliance.missingCount > 0
                    ? `${account.compliance.missingCount} document${account.compliance.missingCount === 1 ? "" : "s"} missing`
                    : null,
                  account.compliance.expiredCount > 0
                    ? `${account.compliance.expiredCount} expired`
                    : null,
                  account.compliance.expiringCount > 0
                    ? `${account.compliance.expiringCount} expiring soon`
                    : null,
                  account.compliance.hasMissingPayoutAccount ? "no verified payout account" : null,
                ].filter(Boolean).join(" · ")}
              </p>
              <ul className="mt-3 space-y-1.5">
                {account.compliance.hasMissingPayoutAccount && (
                  <li className="flex items-center justify-between gap-3 text-xs">
                    <span className="text-foreground">Payout account</span>
                    <span className="badge-warning">No verified account</span>
                  </li>
                )}
                {account.compliance.issues
                  .filter((i: ComplianceIssueItem) => i.issueStatus !== "WAIVED")
                  .map((issue: ComplianceIssueItem) => (
                    <li key={issue.id} className="flex items-center justify-between gap-3 text-xs">
                      <span className="text-foreground">{issue.documentType.name}</span>
                      <span className="flex items-center gap-2">
                        {issue.expiryDate && (
                          <span className="text-muted-foreground">
                            {issue.issueStatus === "EXPIRING_SOON" ? "Expires" : "Expired"} {new Date(issue.expiryDate).toLocaleDateString(undefined, { year: "numeric", month: "short", day: "numeric" })}
                          </span>
                        )}
                        <ComplianceIssueBadge issue={issue} />
                      </span>
                    </li>
                  ))}
              </ul>
              <Link href={`/merchants/compliance/${id}`} className="view-all-link mt-3 inline-block text-xs">
                Manage compliance issues →
              </Link>
            </>
          ) : (
            <p className="mt-0.5 text-sm text-muted-foreground">No compliance issues</p>
          )}
        </div>
      )}

      {/* Business + owner details */}
      <div className="grid gap-4 lg:grid-cols-2">
        <div className="admin-card space-y-4">
          <h2 className="text-sm font-semibold text-foreground">Business Details</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {businessFields.map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className="mt-0.5 text-sm text-foreground">{value}</p>
              </div>
            ))}
          </div>
        </div>

        <div className="admin-card space-y-4">
          <h2 className="text-sm font-semibold text-foreground">Owner &amp; Contact</h2>
          <div className="grid gap-4 sm:grid-cols-2">
            {ownerFields.map(([label, value]) => (
              <div key={label}>
                <p className="text-xs font-medium uppercase tracking-wide text-muted-foreground">{label}</p>
                <p className="mt-0.5 text-sm text-foreground">{value}</p>
              </div>
            ))}
          </div>
        </div>
      </div>

      <div className="grid gap-4 lg:grid-cols-2">
        <MerchantPayoutAccountsSection merchantId={id} accounts={account.payoutAccounts ?? []} canManage={canManagePayouts} holdStatus={account.payoutHoldStatus ?? "NONE"} holdReason={account.payoutHoldReason ?? null} />
        {canManageCommission && (
          <MerchantCommissionRateSection merchantId={id} currentRateBps={account.commissionRateBps} history={commissionHistory} canManage={canManageCommission} />
        )}
      </div>

      {/* Locations — read-only map of this merchant's outlets. Not a
          moderation surface; outlet administration itself stays deferred
          (see CLAUDE.md), this just visualizes what already exists. */}
      <div className="admin-card space-y-4">
        <h2 className="text-sm font-semibold text-foreground">Locations</h2>
        {mappableOutlets.length === 0 ? (
          <EmptyState
            icon={MapPin}
            title="No outlets yet"
            description="This merchant hasn't added any outlets — locations will appear here once they do."
          />
        ) : (
          <MerchantOutletsMap outlets={mappableOutlets} />
        )}
      </div>

      {/* Performance — mock revenue, aggregated across this merchant's outlets. */}
      {outlets.length > 0 && (
        <>
          <div className="grid gap-3 sm:grid-cols-3">
            <div className="stat-card">
              <div className="icon-badge icon-badge-primary h-12 w-12">
                <Wallet className="h-5 w-5" />
              </div>
              <div>
                <p className="stat-card-value">{formatMockCurrency(revenue.revenue)}</p>
                <p className="stat-card-label">Revenue — Last Quarter</p>
              </div>
            </div>
            <div className="stat-card">
              <div className="icon-badge icon-badge-info h-12 w-12">
                <Store className="h-5 w-5" />
              </div>
              <div>
                <p className="stat-card-value">{outlets.length}</p>
                <p className="stat-card-label">Outlet{outlets.length === 1 ? "" : "s"}</p>
              </div>
            </div>
            <div className="stat-card">
              <div className={`icon-badge h-12 w-12 ${revenue.deltaPct >= 0 ? "icon-badge-success" : "icon-badge-danger"}`}>
                {revenue.deltaPct >= 0 ? <TrendingUp className="h-5 w-5" /> : <TrendingDown className="h-5 w-5" />}
              </div>
              <div>
                <p className="stat-card-value">{revenue.deltaPct >= 0 ? "+" : ""}{revenue.deltaPct}%</p>
                <p className="stat-card-label">vs Prior Quarter</p>
              </div>
            </div>
          </div>
          <p className="-mt-4 text-xs text-muted-foreground">
            Revenue is illustrative — replace once Orders/Payments ships. See the platform-wide{" "}
            <Link href="/merchants/revenue" className="view-all-link">Merchant Revenue</Link> page for how this merchant ranks.
          </p>

          <RevenueAreaChart data={revenueSeries} label={account.legalBusinessName} />
        </>
      )}

      {/* Outlets */}
      {outlets.length > 0 && (
        <div className="admin-card overflow-hidden p-0">
          <div className="flex items-center justify-between border-b border-border/60 px-5 py-3">
            <h2 className="text-sm font-semibold text-foreground">
              Outlets ({outlets.length})
            </h2>
            {/* Both destinations carry the merchant filter, so an admin lands on
                this merchant's outlets or inspections rather than everyone's. */}
            <div className="flex items-center gap-3">
              <Link
                href={`/outlets/inspections?merchant=${account.id}&merchantName=${encodeURIComponent(account.legalBusinessName)}&status=`}
                className="view-all-link text-xs"
              >
                Inspections →
              </Link>
              <Link
                href={`/outlets?merchant=${account.id}&merchantName=${encodeURIComponent(account.legalBusinessName)}`}
                className="view-all-link text-xs"
              >
                Moderation →
              </Link>
              {canReadMeals && (
                <Link
                  href={`/meals/dishes?merchant=${account.id}&merchantName=${encodeURIComponent(account.legalBusinessName)}&status=all`}
                  className="view-all-link text-xs"
                >
                  Meals →
                </Link>
              )}
            </div>
          </div>
          <Table>
            <TableHeader>
              <TableRow className="bg-muted/30 hover:bg-muted/30">
                <TableHead className="text-xs uppercase tracking-wide">Name</TableHead>
                <TableHead className="hidden text-xs uppercase tracking-wide sm:table-cell">City</TableHead>
                <TableHead className="text-xs uppercase tracking-wide">Status</TableHead>
                <TableHead className="text-right text-xs uppercase tracking-wide">Revenue — Last Quarter</TableHead>
              </TableRow>
            </TableHeader>
            <TableBody>
              {outletsByRevenue.map((outlet) => (
                <TableRow key={outlet.id} className="hover:bg-muted/10">
                  <TableCell className="font-medium text-foreground">
                    <Link href={`/outlets/${outlet.id}`} className="hover:text-primary hover:underline">{outlet.name}</Link>
                  </TableCell>
                  <TableCell className="hidden text-sm text-muted-foreground sm:table-cell">
                    {outlet.city?.name ?? "—"}
                  </TableCell>
                  <TableCell>
                    <span className={outlet.adminStatus === "ACTIVE" ? "badge-success" : "badge-warning"}>
                      {outlet.adminStatus === "ACTIVE" ? "Active" : outlet.adminStatus}
                    </span>
                  </TableCell>
                  <TableCell className="text-right font-medium tabular-nums text-foreground">
                    {formatMockCurrency(outlet.mockRevenue.revenue)}
                  </TableCell>
                </TableRow>
              ))}
            </TableBody>
          </Table>
        </div>
      )}

      {/*
        Documents — uses DocumentsSection (same component as application review).
        Read-only here: canActOnDocuments=false hides approve/reject, so
        statusMap is just a static snapshot of what the backend returned,
        not live-tracked state. applicationId is passed as the merchantId —
        DocumentRow only uses it for the doc-id-based view signed-url route.
      */}
      {account.documents?.length > 0 && (
        <DocumentsSection
          docs={account.documents}
          applicationId={id}
          canActOnDocuments={false}
          statusMap={Object.fromEntries(account.documents.map((d: { id: string; status: string }) => [d.id, d.status]))}
        />
      )}

    </div>
  )
}