import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantGoLiveStatus } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<MerchantGoLiveStatus>("/merchant/v1/profile/go-live-status"),
  )
}
