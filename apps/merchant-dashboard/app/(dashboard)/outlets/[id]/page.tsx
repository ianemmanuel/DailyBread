import Link from "next/link"
import { notFound } from "next/navigation"
import { PageGrid, SectionGrid } from "@/components/dashboard/layout/DashboardShell"
import { OutletDetailHeader } from "@/components/outlets/OutletDetailHeader"
import { OutletTradingPanel } from "@/components/outlets/OutletTradingPanel"
import { OutletFlagNotice } from "@/components/outlets/OutletFlagNotice"
import { OutletDetailHero } from "@/components/outlets/OutletDetailHero"
import { OutletHoursCard } from "@/components/outlets/OutletHoursCard"
import { OutletInspectionCard } from "@/components/outlets/OutletInspectionCard"
import { OutletProfileSection } from "@/components/outlets/OutletProfileSection"
import { OutletEditSections } from "@/components/outlets/OutletEditSections"
import { getOutlet, getOutletProfile } from "@/lib/merchant/outlets"
import { requireSetupAccess } from "@/lib/merchant/guards"
import { canUse } from "@/lib/merchant/access"
import { ReopenOutletButton } from "@/components/outlets/OutletApplicationActions"

/*
 * Ordered by what the merchant needs first: what's wrong (if anything), what
 * this outlet is, then what they can change. The flag notice moved up from the
 * very bottom — a warning nobody scrolls to is not a warning.
 */
export default async function OutletDetailsPage({
  params,
}: {
  params: Promise<{ id: string }>
}) {
  const session = await requireSetupAccess()

  const { id } = await params
  const outlet = await getOutlet(id)
  if (!outlet) notFound()
  const may = (permission: string) => canUse(session.membership, permission)
  const editsProfile = may("outlets.profile.manage") && outlet.status !== "DECOMMISSIONED"
  const profile = editsProfile ? await getOutletProfile(id) : null

  return (
    <PageGrid>
      <OutletDetailHeader outlet={outlet} />

      {outlet.reviewStatus === "FLAGGED" && <OutletFlagNotice reasons={outlet.flagReasons} />}
      <OutletTradingPanel outlet={outlet} canControl={may("outlets.availability.manage")} />

      {(may("menu.manage") || may("listings.availability.manage")) && (
        <Link href={`/outlets/${outlet.id}/menu`} className="w-fit text-sm font-medium text-[var(--primary)] hover:underline">What this outlet sells, and what it is out of</Link>
      )}

      {outlet.status === "DECOMMISSIONED" && may("outlets.manage") && (
        <div><ReopenOutletButton outletId={outlet.id} /></div>
      )}

      <SectionGrid cols={3}>
        <div className="lg:col-span-2">
          <OutletDetailHero outlet={outlet} />
        </div>
        <OutletHoursCard outletId={outlet.id} schedule={outlet.operatingHours} canEdit={may("outlets.hours.manage")} />
      </SectionGrid>

      <OutletInspectionCard outletId={outlet.id} readiness={outlet.mealPlans} />

      {editsProfile && <OutletProfileSection profile={profile} />}

      <OutletEditSections outlet={outlet} canEdit={may("outlets.manage")} canManageDocuments={may("documents.manage")} />
    </PageGrid>
  )
}
