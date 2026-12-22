import { redirect } from "next/navigation"
import { backendFetch } from "@/lib/api/server"
import { BusinessForm } from "@/components/onboarding/business/BusinessForm"
import { RevisionNotice } from "@/components/applications/RevisionNotice"
import type { MerchantApplicationDetail } from "@repo/types/merchant-app"

export default async function BusinessPage() {
  const application = await backendFetch<MerchantApplicationDetail>("/merchant/v1/application")

  // The backend is the authorization boundary for editability
  // (ensureApplicationEditable) — this is a routing convenience only,
  // so a merchant who lands here mid-review sees the right page instead
  // of a form that would reject their save.
  if (application.status !== "DRAFT" && application.status !== "NEEDS_REVISION") {
    redirect("/application/status")
  }

  return (
    <div className="mx-auto max-w-3xl space-y-6">
      <div>
        <h1 className="font-display text-2xl font-semibold text-foreground sm:text-3xl">
          Business application
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Tell us about your business. You can save and come back at any time before submitting.
        </p>
      </div>

      {application.status === "NEEDS_REVISION" && (
        <RevisionNotice timeline={application.timeline} fallback={application.revisionNotes ?? application.rejectionReason} />
      )}
      {application.status === "DRAFT" && application.appealId && (
        <p className="rounded-xl bg-primary-subtle p-4 text-sm text-primary-subtle-fg">
          Your appeal was accepted, so we&apos;ve carried your previous details over. Check them, then upload your
          documents again before submitting.
        </p>
      )}

      <BusinessForm application={application} />
    </div>
  )
}
