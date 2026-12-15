import type { Metadata } from "next"
import { notFound, redirect } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { ApiCallError } from "@/lib/api"
import { getAdminSession } from "@/lib/auth/session"
import { getMarketplaceArea } from "@/lib/geography/marketplace-areas"
import { getOperationalZone, getOperationalZoneHistory, listOperationalZones } from "@/lib/geography/operational-zones"
import { AdminPermissions } from "@repo/types/admin-app"
import type { OperationalZone } from "@repo/types/admin-app"
import { ZoneDetail } from "@/components/geography/markets/zones/ZoneDetail"

export const metadata: Metadata = { title: "Operational zone" }
export const dynamic = "force-dynamic"

interface Props { params: Promise<{ areaId: string; zoneId: string }> }

export default async function OperationalZonePage({ params }: Props) {
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_ZONES_READ)) redirect("/overview")
  const { areaId, zoneId } = await params
  let zone: OperationalZone
  try {
    zone = await getOperationalZone(zoneId)
  } catch (err) {
    if (err instanceof ApiCallError && err.status === 404) notFound()
    throw err
  }
  // The URL's area must be the zone's own, or the page is a different thing than it says.
  if (zone.marketplaceAreaId !== areaId) notFound()

  const [history, siblings, area] = await Promise.all([
    getOperationalZoneHistory(zoneId).catch(() => null),
    listOperationalZones({ areaId }).catch(() => null),
    getMarketplaceArea(areaId).catch(() => null),
  ])
  // The area's outline and the other live zones, drawn for context.
  const context = [
    ...(area ? [{ id: area.id, name: area.name, state: "AUTHORIZED" as const, boundaries: area.boundaries }] : []),
    ...(siblings?.items ?? [])
      .filter((z) => z.id !== zone.id && z.state !== "RETIRED")
      .map((z) => ({ id: z.id, name: z.name, state: z.state === "ACTIVE" ? ("AUTHORIZED" as const) : ("DRAFT" as const), boundaries: z.boundaries })),
  ]

  return (
    <div className="page-content animate-slide-up">
      <BackButton href={`/geography/markets/${areaId}`}>Back to {zone.area.name}</BackButton>
      <ZoneDetail key={zone.updatedAt} zone={zone} context={context} history={history} />
    </div>
  )
}
