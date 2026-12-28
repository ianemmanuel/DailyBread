import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { expireTags } from "@/lib/cache/expire"
import type { OutletAvailability, SetOutletAvailabilityRequest } from "@repo/types/merchant-app"

//* PUT /api/outlets/[id]/availability — Body: { mode, until?, reason? }
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const { mode, until, reason } = (await req.json()) as SetOutletAvailabilityRequest

  return proxyBackendCall(async () => {
    const saved = await backendFetch<OutletAvailability>(`/merchant/v1/outlets/${encodeURIComponent(id)}/availability`, {
      method: "PUT",
      body  : JSON.stringify({ mode, ...(until ? { until } : {}), ...(reason ? { reason } : {}) }),
    })
    expireTags("merchant-outlets")
    return saved
  })
}
