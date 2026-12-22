import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantApplicationPreview } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() => backendFetch<MerchantApplicationPreview>("/merchant/v1/application/preview"))
}
