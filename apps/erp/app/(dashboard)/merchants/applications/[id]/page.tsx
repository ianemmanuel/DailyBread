import type { Metadata } from "next"
import Link from "next/link"
import { notFound, redirect } from "next/navigation"
import { DetailCard } from "@/components/review/DetailCard"
import { ReviewWorkspace } from "@/components/review/ReviewWorkspace"
import { LogAppealDialog } from "@/components/merchants/LogAppealDialog"
import { BackButton } from "@/components/shared/BackButton"
import { adminFetch, ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getInitials } from "@/lib/initials"
import { AdminPermissions } from "@repo/types/admin-app"
import type { ApplicationRequirementSets } from "@repo/types/admin-app"
import type { ApplicationDetail } from "@/types"

export const metadata: Metadata = { title: "Application Review" }

const day = (iso: string | null) =>
  iso ? new Date(iso).toLocaleDateString("en-GB", { year: "numeric", month: "short", day: "numeric" }) : "—"

export default async function ApplicationDetailPage({ params }: { params: Promise<{ id: string }> }) {
  const { id }  = await params
  const session = await getAdminSession()
  const has     = (p: (typeof AdminPermissions)[keyof typeof AdminPermissions]) => session.permissions.includes(p)
  if (!has(AdminPermissions.MERCHANTS_APPLICATIONS_READ)) redirect("/merchants")

  // Never cached: the capabilities and findings are only right now.
  const app = await adminFetch<ApplicationDetail>(`/admin/v1/merchants/applications/${encodeURIComponent(id)}`, { cache: "no-store" })
    .catch((err) => {
      if (err instanceof ApiCallError && err.status === 404) notFound()
      throw err
    })
  const requirementSets = await adminFetch<ApplicationRequirementSets>(`/admin/v1/merchants/applications/${encodeURIComponent(id)}/requirement-sets`, { cache: "no-store" }).catch(() => null)

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/merchants/applications">Back to Applications</BackButton>

      <div className="admin-card flex flex-wrap items-center gap-4">
        <div className="avatar-circle h-14 w-14 shrink-0 text-lg">{getInitials(app.legalBusinessName ?? "?")}</div>
        <div className="min-w-0 flex-1">
          <h1 className="truncate font-display text-2xl font-semibold text-foreground">{app.legalBusinessName ?? "Unnamed business"}</h1>
          <p className="truncate text-sm text-muted-foreground">{app.businessEmail}</p>
        </div>
        {app.status === "REJECTED" && has(AdminPermissions.MERCHANTS_APPEALS_MANAGE) && (
          <LogAppealDialog subjectType="APPLICATION_REJECTION" applicationId={id} />
        )}
      </div>

      {app.previousApplicationId && (
        <p className="rounded-2xl border border-border bg-muted/30 px-5 py-3 text-sm text-muted-foreground">
          {app.appealId ? "Started after an appeal overturned the decision that ended " : "The applicant applied before: "}
          <Link href={`/merchants/applications/${app.previousApplicationId}`} className="font-medium text-primary hover:underline">their previous application</Link>.
        </p>
      )}

      <ReviewWorkspace kind="merchant" id={id} status={app.status} record={app} countryId={app.country?.id ?? ""} currentAdminId={session.id}
        canUseDocuments={has(AdminPermissions.MERCHANTS_APPLICATIONS_REVIEW)}
        canReadDocuments={has(AdminPermissions.MERCHANTS_DOCUMENTS_VIEW) || has(AdminPermissions.MERCHANTS_DOCUMENTS_REVIEW)}
        requirementSets={requirementSets} mayReevaluate={has(AdminPermissions.MERCHANTS_APPLICATIONS_REEVALUATE_REQUIREMENTS)}
        summary={[
          ["Type", app.merchantType?.name ?? "—"],
          ["Country", app.country?.name ?? "—"],
          ["Submitted", day(app.submittedAt)],
          ["Revisions", app.revisionCount],
        ]}>
        <DetailCard title="Business details" fields={[
          ["Business phone", app.businessPhone],
          ["Registration No.", app.registrationNumber],
          ["Tax ID", app.taxId],
          ["Address", [app.businessAddress, app.addressLine2, app.postalCode].filter(Boolean).join(", ")],
          ["Terms accepted", app.termsAcceptedAt ? `v${app.termsVersion ?? "?"}, ${day(app.termsAcceptedAt)}` : "Not captured"],
        ]} />
        <DetailCard title="Owner and contact" fields={[
          ["Owner", [app.ownerFirstName, app.ownerLastName].filter(Boolean).join(" ")],
          ["Owner email", app.ownerEmail],
          ["Owner phone", app.ownerPhone],
        ]} />
      </ReviewWorkspace>
    </div>
  )
}
