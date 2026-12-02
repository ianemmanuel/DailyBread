import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantProfile, UpsertMerchantProfileRequest } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<MerchantProfile | null>("/merchant/v1/profile"),
  )
}

export async function PUT(req: NextRequest) {
  const body = (await req.json()) as UpsertMerchantProfileRequest

  return proxyBackendCall(() =>
    backendFetch<MerchantProfile>("/merchant/v1/profile", {
      method: "PUT",
      body  : JSON.stringify(body),
    }),
  )
}
