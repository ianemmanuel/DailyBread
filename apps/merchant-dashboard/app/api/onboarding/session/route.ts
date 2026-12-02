import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantSessionData } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() => backendFetch<MerchantSessionData>("/merchant/v1/auth/session"))
}
