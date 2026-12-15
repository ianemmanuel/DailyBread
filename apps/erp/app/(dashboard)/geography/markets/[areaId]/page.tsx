import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getMarketplaceArea, getMarketplaceAreaHistory, listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import { listOperationalZones } from "@/lib/geography/operational-zones"
import { AdminPermissions } from "@repo/types/admin-app"
import type { MarketplaceArea } from "@repo/types/admin-app"
import { AreaDetail } from "@/components/geography/markets/AreaDetail"
import { ZonesPanel } from "@/components/geography/markets/zones/ZonesPanel"

export const metadata: Metadata = { title: "Marketplace area" }
export const dynamic = "force-dynamic"

interface Props { params: Promise<{ areaId: string }> }

export default async function MarketplaceAreaPage({ params }: Props) {
  const { areaId } = await params
  let area: MarketplaceArea
  try {
    area = await getMarketplaceArea(areaId)
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }
  const session = await getAdminSession()
  const canReadZones = session.permissions.includes(AdminPermissions.SETTINGS_ZONES_READ)
  const [history, others, zones] = await Promise.all([
    getMarketplaceAreaHistory(areaId).catch(() => null),
    listMarketplaceAreas().catch(() => null),
    // null = unavailable, shown as such; an admin without the key is not shown the panel at all.
    canReadZones ? listOperationalZones({ areaId }).catch(() => null) : Promise.resolve(null),
  ])
  const context = (others?.items ?? [])
    .filter((a) => a.id !== area.id && a.state !== "RETIRED")
    .map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/geography/markets">Back to marketplace areas</BackButton>
      <AreaDetail key={area.updatedAt} area={area} context={context} history={history} />
      {canReadZones && (
        <ZonesPanel key={`zones-${area.updatedAt}`} area={area} zones={zones?.items ?? null}
          canWrite={session.permissions.includes(AdminPermissions.SETTINGS_ZONES_WRITE)} />
      )}
    </div>
  )
}
