import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantFoodTag } from "@repo/types/merchant-app"

/** GET /api/profile/business-categories — what the merchant's country offers. Cached as its food tags are. */
export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<{ businessCategories: MerchantFoodTag[]; max: number }>("/merchant/v1/profile/business-categories", {
      revalidate: 300,
      tags      : ["merchant-business-categories"],
    }),
  )
}
