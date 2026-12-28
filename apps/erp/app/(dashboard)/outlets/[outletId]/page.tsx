import type { Metadata } from "next"
import { outletTime, tradingBadge, outletFlagLabel } from "@/lib/merchants/outletCodes"
import { outletDisplayStatus, OUTLET_STATUS_BADGE, OUTLET_STATUS_LABEL } from "@/lib/merchants/outletStatus"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import { Flag, ShieldAlert, Ban } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getInitials } from "@/lib/initials"
import { OutletModerationActions } from "@/components/merchants/OutletModerationActions"
import { OutletLocationCard } from "@/components/merchants/OutletLocationCard"
import { OutletProfileCard } from "@/components/merchants/OutletProfileCard"
import { OutletReadinessCard, OutletTradingCard } from "@/components/merchants/OutletTradingCard"
import { ComplianceDocumentsPanel } from "@/components/documents/ComplianceDocumentsPanel"
import { OutletMealPlanReadiness } from "@/components/merchants/OutletMealPlanReadiness"
import { OutletInspectionsPanel } from "@/components/merchants/OutletInspectionsPanel"
import { OutletMenusPanel } from "@/components/merchants/OutletMenusPanel"
import { AdminPermissions } from "@repo/types/admin-app"
import type { AdminOutletDetail, GeographyCheckResult, OutletProfile } from "@repo/types/admin-app"
import type { AdminComplianceState, AdminMenuList, AdminOutletInspectionRow, OutletReviewStatus } from "@/types"

export const metadata: Metadata = { title: "Outlet" }

interface Props { params: Promise<{ outletId: string }> }

const REVIEW_BADGE: Record<OutletReviewStatus, string> = {
  AUTO_APPROVED     : "badge-success",
  FLAGGED           : "badge-warning",
  MANUALLY_APPROVED : "badge-success",
  MANUALLY_REJECTED : "badge-danger",
}
const REVIEW_LABEL: Record<OutletReviewStatus, string> = {
  AUTO_APPROVED: "Auto-approved", FLAGGED: "Flagged", MANUALLY_APPROVED: "Approved", MANUALLY_REJECTED: "Rejected",
}
export default async function OutletDetailPage({ params }: Props) {
  const { outletId } = await params
  const session = await getAdminSession()

  if (!session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_READ)) redirect("/merchants")
  const canModerate  = session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_MODERATE)
  const canInspect   = session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_INSPECT)
  const canWaive     = session.permissions.includes(AdminPermissions.MERCHANTS_INSPECTIONS_WAIVE)
  const seesDocuments = session.permissions.includes(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW) || session.permissions.includes(AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW)
  // The admin location check at the outlet's point (geography slice 9, D2).
  const canCheckGeography = session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_READ)
  // A filter into the meals queue, not an authorization: the meals API
  // applies its own permission and the merchant's country scope.
  const canReadMeals = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)

  // Never cached: whether it trades and is open depends on the clock.
  let outlet: AdminOutletDetail
  try {
    outlet = await adminFetch<AdminOutletDetail>(`/admin/v1/merchants/outlets/${outletId}`, { cache: "no-store" })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const [profile, outletDocuments, outletInspections, outletMenus, geographyCheck] = await Promise.all([
    adminFetch<OutletProfile>(`/admin/v1/merchants/outlets/${outletId}/profile`, { cache: "no-store" }).catch(() => null),
    // Never cached: decisions are made from what is shown. null: the read failed.
    seesDocuments
      ? adminFetch<AdminComplianceState>(`/admin/v1/merchants/outlets/${outletId}/documents`, { cache: "no-store" }).catch(() => null)
      : Promise.resolve(null),
    adminFetch<AdminOutletInspectionRow[]>(`/admin/v1/merchants/outlets/${outletId}/inspections`, { cache: "no-store" }).catch(() => null),
    // Read only, under meals:read. A failed read stays null — never shown as
    // "no menus".
    canReadMeals
      ? adminFetch<AdminMenuList>(`/admin/v1/catalogue/menus?outlet=${encodeURIComponent(outletId)}&pageSize=100`, { cache: "no-store" })
          .catch(() => null)
      : Promise.resolve(undefined),
    // Never cached: the answer depends on the clock (restrictions). A refusal
    // (a MARKET admin's check outside its own area, 404) or an outage only loses the panel.
    canCheckGeography
      ? adminFetch<GeographyCheckResult>(
          `/admin/v1/geography/check?latitude=${outlet.latitude}&longitude=${outlet.longitude}`,
          { cache: "no-store" },
        ).then(
          (result) => ({ result, unavailable: undefined }),
          (err) => ({
            result     : null,
            unavailable: err instanceof ApiCallError && err.status === 404
              ? "The location check is not available for your account's scope."
              : "The location check could not be completed just now.",
          }),
        )
      : Promise.resolve({ result: null, unavailable: undefined }),
  ])

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/outlets">Back to Outlets</BackButton>

      <div className="admin-card flex flex-col gap-4 sm:flex-row sm:items-start sm:justify-between">
        <div className="flex items-start gap-4">
          <div className="avatar-circle h-14 w-14 shrink-0 text-lg">
            {getInitials(outlet.name)}
          </div>
          <div>
            <h1 className="font-display text-xl font-semibold text-foreground">{outlet.name}</h1>
            <Link href={`/merchants/accounts/${outlet.merchantId}`} className="text-sm text-primary hover:underline">
              {outlet.merchant.legalBusinessName}
            </Link>
            {canReadMeals && (
              <Link
                href={`/meals/dishes?outlet=${outlet.id}&outletName=${encodeURIComponent(outlet.name)}&status=all`}
                className="ml-3 text-sm text-primary hover:underline"
              >
                Meals sold here →
              </Link>
            )}
            {canReadMeals && (
              <Link
                href={`/meals/listings?outlet=${outlet.id}&outletName=${encodeURIComponent(outlet.name)}`}
                className="ml-3 text-sm text-primary hover:underline"
              >
                Listings here →
              </Link>
            )}
            <div className="mt-2 flex flex-wrap items-center gap-2">
              <span className={REVIEW_BADGE[outlet.reviewStatus]}>{REVIEW_LABEL[outlet.reviewStatus]}</span>
              <span className={OUTLET_STATUS_BADGE[outletDisplayStatus(outlet)]}>{OUTLET_STATUS_LABEL[outletDisplayStatus(outlet)] ?? outletDisplayStatus(outlet)}</span>
              {outlet.clearanceStatus === "PENDING_DOCUMENTS" && <span className="badge-warning">Pending document</span>}
              {outlet.isMainOutlet && <span className="badge-neutral">Main outlet</span>}
              <span className={tradingBadge(outlet.trading).badge}>{tradingBadge(outlet.trading).label}</span>
            </div>
          </div>
        </div>

        <OutletModerationActions outlet={outlet} canModerate={canModerate} />
      </div>

      {outlet.reviewStatus === "MANUALLY_REJECTED" && outlet.rejectionReason && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
          <p className="text-sm font-semibold text-destructive">Rejected</p>
          <p className="mt-0.5 text-sm text-foreground">{outlet.rejectionReason}</p>
        </div>
      )}

      {outlet.flagReasons.length > 0 && (
        <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <Flag className="h-4 w-4 shrink-0 text-warning" />
            <p className="text-sm font-semibold text-foreground">Flagged</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">
            {outlet.flagReasons.map((r) => outletFlagLabel(r)).join(", ")}
          </p>
          {outlet.flaggedAt && <p className="mt-1 text-xs text-muted-foreground">Since {new Date(outlet.flaggedAt).toLocaleDateString()}</p>}
        </div>
      )}

      {outlet.status === "SUSPENDED" && (
        <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
            <p className="text-sm font-semibold text-warning">Suspended</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">{outlet.suspensionReason ?? "No reason on record"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {outlet.suspendedAt && `Since ${new Date(outlet.suspendedAt).toLocaleDateString()}`}
            {outlet.suspendedUntil && ` — until ${new Date(outlet.suspendedUntil).toLocaleDateString()}`}
          </p>
          {outlet.suspendedByCompliance && (
            <p className="mt-1 text-xs text-muted-foreground">
              A required document stops this outlet. That suspension lifts by itself once the document under Documents is in order.
            </p>
          )}
        </div>
      )}

      {outlet.status === "DECOMMISSIONED" && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 shrink-0 text-destructive" />
            <p className="text-sm font-semibold text-destructive">Decommissioned</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">{outlet.decommissionReason ?? "No reason on record"}</p>
          {outlet.decommissionedAt && <p className="mt-1 text-xs text-muted-foreground">Since {new Date(outlet.decommissionedAt).toLocaleDateString()}</p>}
        </div>
      )}

      {(outlet.status === "PENDING_ACTIVATION" || outlet.status === "SUSPENDED") && <OutletReadinessCard readiness={outlet.readiness} />}

      <OutletTradingCard outlet={outlet} />
      {outlet.activatedAt && (
        <p className="px-1 text-xs text-muted-foreground">
          Activated {outletTime(outlet.activatedAt, outlet.trading.timezone)}{outlet.activatedByItself ? " automatically, once every requirement was met" : " by an admin"}.
        </p>
      )}

      <OutletProfileCard profile={profile} />

      <OutletMealPlanReadiness readiness={outlet.mealPlans} allowedHere={outlet.place.capabilities.mealPlans} />

      {outletMenus !== undefined && <OutletMenusPanel list={outletMenus} outletId={outletId} />}

      <OutletInspectionsPanel
        outletId={outletId}
        inspections={outletInspections}
        canInspect={canInspect}
        canWaive={canWaive}
        inspectionRequired={outlet.mealPlans.inspectionRequired}
      />

      {seesDocuments && <ComplianceDocumentsPanel state={outletDocuments} />}

      <OutletLocationCard
        outlet={outlet}
        place={outlet.place}
        check={geographyCheck.result}
        checkUnavailable={geographyCheck.unavailable}
        canCheck={canCheckGeography}
      />
    </div>
  )
}
