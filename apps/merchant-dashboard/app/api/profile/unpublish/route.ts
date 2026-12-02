import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantProfile } from "@repo/types/merchant-app"

export async function POST() {
  return proxyBackendCall(() =>
    backendFetch<MerchantProfile>("/merchant/v1/profile/unpublish", { method: "POST" }),
  )
}
