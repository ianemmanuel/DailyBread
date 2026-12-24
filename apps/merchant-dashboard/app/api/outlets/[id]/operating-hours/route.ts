import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { expireTags } from "@/lib/cache/expire"
import type { OperatingDay, OutletOperatingHours } from "@repo/types/merchant-app"

//* PUT /api/outlets/[id]/operating-hours — Body: { hours } for a week of the
//* outlet's own, or { inherit: true } to follow the merchant's default.
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = (await req.json()) as { hours?: OperatingDay[]; inherit?: boolean }

  return proxyBackendCall(async () => {
    const saved = await backendFetch<OutletOperatingHours>(`/merchant/v1/outlets/${encodeURIComponent(id)}/operating-hours`, {
      method: "PUT",
      body  : JSON.stringify(body.inherit ? { inherit: true } : { hours: body.hours }),
    })
    expireTags("merchant-outlets")
    return saved
  })
}
