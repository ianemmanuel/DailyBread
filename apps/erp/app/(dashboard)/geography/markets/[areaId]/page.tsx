import type { Metadata } from "next"
import { notFound } from "next/navigation"
import { BackButton } from "@/components/shared/BackButton"
import { ApiCallError } from "@/lib/api"
import { getMarketplaceArea, getMarketplaceAreaHistory, listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import type { MarketplaceArea } from "@repo/types/admin-app"
import { AreaDetail } from "@/components/geography/markets/AreaDetail"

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
  const [history, others] = await Promise.all([
    getMarketplaceAreaHistory(areaId).catch(() => null),
    listMarketplaceAreas().catch(() => null),
  ])
  const context = (others?.items ?? [])
    .filter((a) => a.id !== area.id && a.state !== "RETIRED")
    .map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))

  return (
    <div className="page-content animate-slide-up">
      <BackButton href="/geography/markets">Back to marketplace areas</BackButton>
      <AreaDetail key={area.updatedAt} area={area} context={context} history={history} />
    </div>
  )
}
