import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { Store, FileText, FileClock, Building2, MapPin, ShieldAlert, Scale, UserCheck, TrendingUp } from "lucide-react"
import { adminFetch } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import { MerchantsSectionsGrid, type MerchantSectionCard } from "@/components/merchants/home/MerchantsSectionsGrid"
import type { ApplicationListResult, MerchantListResult, ComplianceGroupsResult, MerchantAppealListResult, OutletApplicationListResult, MerchantProfileListResult, AdminOutletListResult } from "@/types"

export const metadata: Metadata = { title: "Merchants" }
export const revalidate = 120

async function count(path: string): Promise<number> {
  return adminFetch<{ total: number }>(path, { next: { revalidate: 120 } })
    .then((r) => r.total)
    .catch(() => 0)
}

/**
 * Permission-gated grid of every /merchants/* section — replaces the old
 * two-card (Applications/Accounts only) home, which under-represented
 * Outlets/Compliance/Appeals/Profiles/Revenue once those shipped. "How
 * application review works" moved to a button + AlertDialog at the
 * bottom of /merchants/applications — this page's job is orientation
 * across the whole module, not a workflow explainer for one part of it.
 */
export default async function MerchantsPage() {
  const session = await getAdminSession()
  const has = (p: (typeof AdminPermissions)[keyof typeof AdminPermissions]) => session.permissions.includes(p)

  const canReadApps       = has(AdminPermissions.MERCHANTS_APPLICATIONS_READ)
  const canReadAccounts   = has(AdminPermissions.MERCHANTS_ACCOUNTS_READ)
  const canReadOutlets    = has(AdminPermissions.MERCHANTS_OUTLETS_READ)
  const canReadCompliance = has(AdminPermissions.MERCHANTS_COMPLIANCE_READ)
  const canReadOutletApps = has(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ)
  const canReadAppeals    = has(AdminPermissions.MERCHANTS_APPEALS_READ)
  const canReadProfiles   = has(AdminPermissions.MERCHANTS_PROFILES_READ)

  if (!canReadApps && !canReadOutletApps && !canReadAccounts && !canReadOutlets && !canReadCompliance && !canReadAppeals && !canReadProfiles) {
    redirect("/overview")
  }

  const [
    pendingApps, activeAccounts, flaggedOutlets, complianceGroups, openAppeals, flaggedProfiles, pendingOutletApps,
  ] = await Promise.all([
    canReadApps
      ? adminFetch<ApplicationListResult>(`/admin/v1/merchants/applications?status=SUBMITTED&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadAccounts
      ? adminFetch<MerchantListResult>(`/admin/v1/merchants/accounts?status=ACTIVE&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadOutlets
      ? adminFetch<AdminOutletListResult>(`/admin/v1/merchants/outlets?reviewStatus=FLAGGED&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadCompliance
      ? adminFetch<ComplianceGroupsResult>(`/admin/v1/merchants/compliance/by-merchant?pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadAppeals
      ? adminFetch<MerchantAppealListResult>(`/admin/v1/merchants/appeals?status=OPEN&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadProfiles
      ? adminFetch<MerchantProfileListResult>(`/admin/v1/merchants/profiles?status=FLAGGED&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
    canReadOutletApps
      ? adminFetch<OutletApplicationListResult>(`/admin/v1/merchants/outlet-applications?status=SUBMITTED&pageSize=1`, { next: { revalidate: 120 } }).catch(() => ({ total: 0 }))
      : Promise.resolve({ total: 0 }),
  ])

  const cards: MerchantSectionCard[] = []
  if (canReadApps) cards.push({
    href: "/merchants/applications", icon: FileText, badgeClass: "icon-badge-primary",
    title: "Applications", description: "Claim, review, and decide on merchant onboarding applications.",
    count: pendingApps.total, countLabel: "awaiting review",
  })
  if (canReadOutletApps) cards.push({
    href: "/outlets/applications", icon: FileClock, badgeClass: "icon-badge-primary",
    title: "Outlet applications", description: "Decide on new outlets and on reopening closed ones.",
    count: pendingOutletApps.total, countLabel: "awaiting review",
  })
  if (canReadAccounts) cards.push({
    href: "/merchants/accounts", icon: Building2, badgeClass: "icon-badge-success",
    title: "Accounts", description: "Manage live merchant accounts — suspend, reinstate, or ban.",
    count: activeAccounts.total, countLabel: "active on the platform",
  })
  if (canReadOutlets) cards.push({
    href: "/outlets", icon: MapPin, badgeClass: "icon-badge-warning",
    title: "Outlets", description: "Cross-merchant outlet moderation and suspend/ban controls.",
    count: flaggedOutlets.total, countLabel: "flagged for review", urgent: true,
  })
  if (canReadCompliance) cards.push({
    href: "/merchants/compliance", icon: ShieldAlert, badgeClass: "icon-badge-danger",
    title: "Compliance", description: "Missing, expired, or expiring documents — plus payout-account issues, by merchant.",
    count: complianceGroups.total, countLabel: "merchants with open issues", urgent: true,
  })
  if (canReadAppeals) cards.push({
    href: "/merchants/appeals", icon: Scale, badgeClass: "icon-badge-info",
    title: "Appeals", description: "Formal appeals against a rejection, suspension, or ban.",
    count: openAppeals.total, countLabel: "open",
  })
  if (canReadProfiles) cards.push({
    href: "/merchants/profiles", icon: UserCheck, badgeClass: "icon-badge-warning",
    title: "Profiles", description: "Public-profile moderation — flagged for content or a duplicate name.",
    count: flaggedProfiles.total, countLabel: "flagged", urgent: true,
  })
  if (has(AdminPermissions.FINANCE_REPORTS_READ)) cards.push({
    href: "/finance/merchants", icon: TrendingUp, badgeClass: "icon-badge-info",
    title: "Revenue", description: "Top merchants by outlet revenue, trend, and who needs attention.",
  })

  return (
    <div className="page-content animate-slide-up">
      <div className="admin-card flex items-center gap-4">
        <div className="icon-badge icon-badge-primary h-12 w-12">
          <Store className="h-5 w-5" />
        </div>
        <div>
          <h1 className="font-display text-2xl font-semibold tracking-tight text-foreground">Merchants</h1>
          <p className="mt-0.5 text-sm text-muted-foreground">
            Onboard, review, and manage every merchant on the platform.
          </p>
        </div>
      </div>

      <MerchantsSectionsGrid cards={cards} />
    </div>
  )
}
