import type { Metadata } from "next"
import { redirect, notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import Link from "next/link"
import { Flag, ShieldAlert, Ban } from "lucide-react"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getInitials } from "@/lib/initials"
import { OutletModerationActions } from "@/components/merchants/OutletModerationActions"
import { OutletLocationCard } from "@/components/merchants/OutletLocationCard"
import { OutletGoLiveStatus } from "@/components/merchants/OutletGoLiveStatus"
import { OutletDocumentsPanel } from "@/components/merchants/OutletDocumentsPanel"
import { OutletMealPlanReadiness } from "@/components/merchants/OutletMealPlanReadiness"
import { OutletInspectionsPanel } from "@/components/merchants/OutletInspectionsPanel"
import { OutletMenusPanel, type AdminOutletMenu } from "@/components/merchants/OutletMenusPanel"
import { AdminPermissions } from "@repo/types/admin-app"
import type { GeographyCheckResult } from "@repo/types/admin-app"
import type { AdminOutlet, OutletReviewStatus, AdminOutletDocumentRow, OutletInspectionRow } from "@/types"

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
const ADMIN_STATUS_BADGE: Record<string, string> = {
  ACTIVE: "badge-success", SUSPENDED: "badge-warning", SUSPENDED_COMPLIANCE: "badge-warning", BANNED: "badge-danger",
}
const ADMIN_STATUS_LABEL: Record<string, string> = {
  ACTIVE: "Active", SUSPENDED: "Suspended", SUSPENDED_COMPLIANCE: "Suspended · document expired", BANNED: "Banned",
}
const FLAG_REASON_LABEL: Record<string, string> = {
  INAPPROPRIATE_NAME    : "Inappropriate name",
  DUPLICATE_NAME_IN_CITY: "Duplicate name in city",
  DUPLICATE_COORDINATES : "Duplicate coordinates",
}

export default async function OutletDetailPage({ params }: Props) {
  const { outletId } = await params
  const session = await getAdminSession()

  if (!session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_READ)) redirect("/merchants")
  const canModerate  = session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_MODERATE)
  const canInspect   = session.permissions.includes(AdminPermissions.MERCHANTS_OUTLETS_INSPECT)
  // The admin location check at the outlet's point (geography slice 9, D2).
  const canCheckGeography = session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_READ)
  // A filter into the meals queue, not an authorization: the meals API
  // applies its own permission and the merchant's country scope.
  const canReadMeals = session.permissions.includes(AdminPermissions.MERCHANTS_MEALS_READ)

  let outlet: AdminOutlet
  try {
    outlet = await adminFetch<AdminOutlet>(`/admin/v1/merchants/outlets/${outletId}`, {
      next: { revalidate: 60, tags: [`outlet-${outletId}`, "merchant-outlets-admin"] },
    })
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }

  const [outletDocuments, outletInspections, outletMenus, geographyCheck] = await Promise.all([
    adminFetch<AdminOutletDocumentRow[]>(
      `/admin/v1/merchants/outlets/${outletId}/documents`,
      { next: { revalidate: 60, tags: [`outlet-${outletId}`] } },
    ).catch(() => [] as AdminOutletDocumentRow[]),
    adminFetch<OutletInspectionRow[]>(
      `/admin/v1/merchants/outlets/${outletId}/inspections`,
      { next: { revalidate: 60, tags: [`outlet-${outletId}`] } },
    ).catch(() => [] as OutletInspectionRow[]),
    // Read only, under meals:read. A failed read stays null — never shown as
    // "no menus".
    canReadMeals
      ? adminFetch<AdminOutletMenu[]>(`/admin/v1/merchants/meals/menus?outletId=${encodeURIComponent(outletId)}`)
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
              <span className={ADMIN_STATUS_BADGE[outlet.adminStatus]}>{ADMIN_STATUS_LABEL[outlet.adminStatus] ?? outlet.adminStatus}</span>
              {outlet.clearanceStatus === "PENDING_DOCUMENTS" && <span className="badge-warning">Pending document</span>}
              {outlet.isMainOutlet && <span className="badge-neutral">Main outlet</span>}
              {outlet.isTemporarilyClosed && <span className="badge-warning">Temporarily closed</span>}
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
            {outlet.flagReasons.map((r) => FLAG_REASON_LABEL[r] ?? r).join(", ")}
          </p>
          {outlet.flaggedAt && <p className="mt-1 text-xs text-muted-foreground">Since {new Date(outlet.flaggedAt).toLocaleDateString()}</p>}
        </div>
      )}

      {outlet.adminStatus === "SUSPENDED" && (
        <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
            <p className="text-sm font-semibold text-warning">Suspended</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">{outlet.adminSuspensionReason ?? "No reason on record"}</p>
          <p className="mt-1 text-xs text-muted-foreground">
            {outlet.adminSuspendedAt && `Since ${new Date(outlet.adminSuspendedAt).toLocaleDateString()}`}
            {outlet.adminSuspendUntil && ` — until ${new Date(outlet.adminSuspendUntil).toLocaleDateString()}`}
          </p>
        </div>
      )}

      {outlet.adminStatus === "SUSPENDED_COMPLIANCE" && (
        <div className="rounded-2xl border border-warning/30 bg-warning-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <ShieldAlert className="h-4 w-4 shrink-0 text-warning" />
            <p className="text-sm font-semibold text-warning">Suspended — document expired</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">
            A CRITICAL required document for this outlet expired past its grace window. The outlet
            returns to active automatically once the merchant uploads a current version and it is
            approved below.
          </p>
        </div>
      )}

      {outlet.adminStatus === "BANNED" && (
        <div className="rounded-2xl border border-destructive/30 bg-destructive-bg px-5 py-4">
          <div className="flex items-center gap-2">
            <Ban className="h-4 w-4 shrink-0 text-destructive" />
            <p className="text-sm font-semibold text-destructive">Banned</p>
          </div>
          <p className="mt-0.5 text-sm text-foreground">{outlet.adminBanReason ?? "No reason on record"}</p>
          {outlet.adminBannedAt && <p className="mt-1 text-xs text-muted-foreground">Since {new Date(outlet.adminBannedAt).toLocaleDateString()}</p>}
        </div>
      )}

      {outlet.goLiveStatus && <OutletGoLiveStatus status={outlet.goLiveStatus} />}

      {outlet.mealPlanReadiness && <OutletMealPlanReadiness readiness={outlet.mealPlanReadiness} />}

      {outletMenus !== undefined && <OutletMenusPanel menus={outletMenus} />}

      <OutletInspectionsPanel
        outletId={outletId}
        inspections={outletInspections}
        canInspect={canInspect}
        inspectionRequired={outlet.mealPlanReadiness?.inspectionRequired ?? true}
      />

      <OutletDocumentsPanel outletId={outletId} documents={outletDocuments} canModerate={canModerate} />

      <OutletLocationCard
        outlet={outlet}
        geography={outlet.goLiveStatus?.geography ?? null}
        check={geographyCheck.result}
        checkUnavailable={geographyCheck.unavailable}
        canCheck={canCheckGeography}
      />
    </div>
  )
}
