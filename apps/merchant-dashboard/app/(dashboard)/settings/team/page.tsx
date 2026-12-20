import { PageHeader } from "@/components/dashboard/layout/PageHeader"
import { PageGrid } from "@/components/dashboard/layout/DashboardShell"
import { TeamPanel } from "@/components/team/TeamPanel"
import { requirePermission } from "@/lib/merchant/guards"
import { getOutlets } from "@/lib/merchant/outlets"

/*
 * /settings/team: the merchant's members and invitations. Shown to a member who
 * can manage members (MERCHANT_ADMIN); the Go backend enforces it on every call.
 */
export default async function TeamPage() {
  await requirePermission("members.manage")
  const { outlets } = await getOutlets({ pageSize: 50 })

  return (
    <PageGrid>
      <PageHeader
        title="Team"
        description="Invite people to work with you and choose what each can do. A merchant always keeps at least one admin."
      />
      <TeamPanel outlets={outlets.map((o) => ({ id: o.id, name: o.name }))} />
    </PageGrid>
  )
}
