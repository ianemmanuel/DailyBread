import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type {
  MerchantApplicationDetail,
  CreateMerchantApplicationRequest,
  UpdateMerchantApplicationRequest,
} from "@repo/types/merchant-app"

const PATH = "/merchant/v1/application"

export async function GET() {
  return proxyBackendCall(() => backendFetch<MerchantApplicationDetail>(PATH))
}

export async function POST(req: NextRequest) {
  const body = (await req.json()) as CreateMerchantApplicationRequest
  return proxyBackendCall(() => backendFetch(PATH, { method: "POST", body: JSON.stringify(body) }))
}

export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as UpdateMerchantApplicationRequest
  return proxyBackendCall(() => backendFetch(PATH, { method: "PATCH", body: JSON.stringify(body) }))
}
