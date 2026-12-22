import { notFound, redirect } from "next/navigation"
import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { RevisionNotice } from "@/components/applications/RevisionNotice"
import { OutletApplicationForm } from "@/components/outlets/OutletApplicationForm"
import { getOutletApplication, getOutletFormOptions } from "@/lib/merchant/outlet-applications"
import { requirePermission } from "@/lib/merchant/guards"

export default async function EditOutletApplicationPage({ params }: { params: Promise<{ id: string }> }) {
  await requirePermission("outlets.manage")
  const { id } = await params
  const application = await getOutletApplication(id)
  if (!application) notFound()
  if (!application.canEdit) redirect(`/outlets/applications/${id}`)
  const options = await getOutletFormOptions()

  return (
    <PageGrid>
      <PageHeader title="Edit outlet details" description={application.name ?? undefined} />
      <div className="mx-auto w-full max-w-2xl space-y-6">
        {application.status === "NEEDS_REVISION" && <RevisionNotice timeline={application.timeline} />}
        <OutletApplicationForm {...options} application={application} />
      </div>
    </PageGrid>
  )
}
