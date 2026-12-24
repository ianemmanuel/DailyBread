import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { expireTags } from "@/lib/cache/expire"
import type { MerchantOperatingHours } from "@repo/types/merchant-app"

//* PUT /api/operating-hours — Body: { hours }. The merchant's default week;
//* every outlet that follows it changes with it.
export async function PUT(req: NextRequest) {
  const { hours } = (await req.json()) as MerchantOperatingHours

  return proxyBackendCall(async () => {
    const saved = await backendFetch<MerchantOperatingHours>("/merchant/v1/operating-hours", {
      method: "PUT",
      body  : JSON.stringify({ hours }),
    })
    expireTags("merchant-outlets")
    return saved
  })
}
