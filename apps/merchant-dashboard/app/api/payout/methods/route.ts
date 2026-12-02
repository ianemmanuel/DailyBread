import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { AvailablePayoutMethod } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<AvailablePayoutMethod[]>("/merchant/v1/payouts/methods"),
  )
}
