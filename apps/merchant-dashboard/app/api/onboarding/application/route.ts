import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type {
  MerchantApplicationDetail,
  CreateMerchantApplicationRequest,
  UpdateMerchantApplicationRequest,
} from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<MerchantApplicationDetail>("/merchant/v1/application/get"),
  )
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as CreateMerchantApplicationRequest

  return proxyBackendCall(() =>
    backendFetch<MerchantApplicationDetail>("/merchant/v1/application/create", {
      method: "POST",
      body: JSON.stringify(body),
    }),
  )
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as UpdateMerchantApplicationRequest

  return proxyBackendCall(() =>
    backendFetch<MerchantApplicationDetail>("/merchant/v1/application/update", {
      method: "PATCH",
      body: JSON.stringify(body),
    }),
  )
}
