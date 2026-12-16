import type { Metadata } from "next"
import { redirect } from "next/navigation"
import { getAdminSession } from "@/lib/auth/session"
import { listMarketplaceAreas } from "@/lib/geography/marketplace-areas"
import { AdminPermissions } from "@repo/types/admin-app"
import type { MarketplaceAreaList } from "@repo/types/admin-app"
import { LocationCheck } from "@/components/geography/check/LocationCheck"

export const metadata: Metadata = { title: "Check a location" }
export const dynamic = "force-dynamic"

// Geography slice 8: what the Go backend decides at a point. The areas drawn
// are context only (the admin's own scope); the check itself is the server's.
export default async function CheckLocationPage({ searchParams }: {
  searchParams: Promise<{ latitude?: string; longitude?: string }>
}) {
  const { latitude, longitude } = await searchParams
  // Prefilled from an outlet's page; parseCheckInput validates it like typing.
  const initial = typeof latitude === "string" && typeof longitude === "string" ? { latitude, longitude } : undefined
  const session = await getAdminSession()
  if (!session.permissions.includes(AdminPermissions.SETTINGS_GEOGRAPHY_READ)) redirect("/overview")

  let areas: MarketplaceAreaList | null = null
  try {
    areas = await listMarketplaceAreas({ state: "authorized" })
  } catch {
    areas = null
  }

  return (
    <div className="page-content animate-slide-up">
      <div className="flex flex-col gap-1">
        <h1 className="text-2xl font-semibold">Check a location</h1>
        <p className="text-sm text-muted-foreground">
          Which marketplace area and zone a point falls in, and whether outlet registration, ordering, delivery, pickup and
          meal plans are allowed there, as the platform will decide it. Nothing calls these decisions yet.
        </p>
      </div>
      {areas === null && (
        <p className="rounded-md border border-amber-300 bg-amber-50 px-3 py-2 text-sm">
          The areas could not be drawn on the map. You can still check a point.
        </p>
      )}
      <LocationCheck
        initial={initial}
        context={(areas?.items ?? []).map((a) => ({ id: a.id, name: a.name, state: a.state, boundaries: a.boundaries }))}
      />
    </div>
  )
}
