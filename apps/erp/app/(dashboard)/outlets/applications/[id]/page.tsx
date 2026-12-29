import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { Store } from "lucide-react"
import { DetailCard } from "@/components/review/DetailCard"
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace"
import { BackButton } from "@/components/shared/BackButton"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { AdminPermissions } from "@repo/types/admin-app"
import type { ApplicationRequirementSets } from "@repo/types/admin-app"
import type { OutletApplicationDetail } from "@/types"

export const metadata: Metadata = { title: "Outlet Application Review" }

export default async function OutletApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  const { id }  = await params
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_READ)) redirect("/overview")

  const app = await adminFetch<OutletApplicationDetail>(`/admin/v1/merchants/outlet-applications/${encodeURIComponent(id)}`, { cache: "no-store" })
    .catch((err) => {
      if (err instanceof ApiCallError && err.status === 404) notFound()
      throw err
    })
  const requirementSets = await adminFetch<ApplicationRequirementSets>(`/admin/v1/merchants/outlet-applications/${encodeURIComponent(id)}/requirement-sets`, { cache: "no-store" }).catch(() => null)
  const link = "font-medium text-primary hover:underline"

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/outlets/applications">Back to Outlet Applications</BackButton>

      <div className="admin-card flex flex-wrap items-center gap-4">
        <div className="icon-badge icon-badge-primary h-14 w-14 shrink-0"><Store className="h-6 w-6" /></div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-semibold text-foreground">{app.name ?? "Unnamed outlet"}</h1>
          <Link href={`/merchants/accounts/${app.merchant.id}`} className="text-sm text-muted-foreground hover:text-primary">{app.merchant.legalBusinessName}</Link>
        </div>
        {app.outletId && <Link href={`/outlets/${app.outletId}`} className={`text-sm ${link}`}>{app.status === "APPROVED" ? "Open the outlet" : "See the closed outlet"}</Link>}
      </div>

      <ReviewWorkspace kind="outlet" id={id} status={app.status} record={app} countryId={app.country.id} currentAdminId={session.id}
        canUseDocuments={session.permissions.includes(AdminPermissions.MERCHANTS_OUTLET_APPLICATIONS_REVIEW)}
        canReadDocuments={[AdminPermissions.MERCHANTS_DOCUMENTS_VIEW, AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW].some((p) => session.permissions.includes(p))}
        requirementSets={requirementSets} mayReevaluate={session.permissions.includes(AdminPermissions.MERCHANTS_APPLICATIONS_REEVALUATE_REQUIREMENTS)}
        summary={[
          ["Kind", app.kind === "REASSESSMENT" ? "Reopening" : "New outlet"],
          ["Country", app.country.name],
          ["Submitted", app.submittedAt ? new Date(app.submittedAt).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"],
          ["Revisions", app.revisionCount],
        ]}>
        <DetailCard title="Outlet details" fields={[
          ["Operating format", app.operatingFormat?.name],
          ["City", app.city?.name],
          ["Address", [app.addressLine1, app.addressLine2, app.neighborhood, app.postalCode].filter(Boolean).join(", ")],
          ["Map location", app.latitude !== null && app.longitude !== null
            ? <a key="map" className={link} target="_blank" rel="noopener noreferrer" href={`https://www.google.com/maps?q=${app.latitude},${app.longitude}`}>{app.latitude.toFixed(5)}, {app.longitude.toFixed(5)}</a>
            : null],
          ["Phone", app.phone],
          ["Email", app.email],
          ["Delivery radius", app.deliveryRadius !== null ? `${app.deliveryRadius} km` : null],
          ["Description", app.bio],
        ]} />
      </ReviewWorkspace>
    </div>
  )
}
