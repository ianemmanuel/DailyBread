import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { ProfileReviewNotice } from "@/components/profile/ProfileReviewNotice"
import { ProfileForm } from "@/components/profile/ProfileForm"
import { requireSetupAccess } from "@/lib/merchant/guards"

export default async function ProfilePage() {
  await requireSetupAccess()

  return (
    <PageGrid>
      <PageHeader
        title="Public profile"
        description="How customers see your business."
      />
      <ProfileReviewNotice />
      <ProfileForm />
    </PageGrid>
  )
}
