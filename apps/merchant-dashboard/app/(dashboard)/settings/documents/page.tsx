import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { DocumentsSection } from "@/components/documents/DocumentsSection"
import { ACCOUNT_DOCUMENTS } from "@/lib/documents"
import { requireDocumentsAccess } from "@/lib/merchant/guards"

export default async function DocumentsPage() {
  await requireDocumentsAccess()

  return (
    <PageGrid>
      <PageHeader
        title="Documents"
        description="Keep your business documents current — missing or expired ones can affect your account."
      />
      <DocumentsSection api={ACCOUNT_DOCUMENTS} />
    </PageGrid>
  )
}
