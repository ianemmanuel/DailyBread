import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { PayoutVerificationRequirement } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<PayoutVerificationRequirement>("/merchant/v1/payouts/verification-requirement"),
  )
}
