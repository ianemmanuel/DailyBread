import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantAccountDocumentStatusRow } from "@repo/types/merchant-app"

export async function GET() {
  return proxyBackendCall(() =>
    backendFetch<MerchantAccountDocumentStatusRow[]>("/merchant/v1/account-documents/status"),
  )
}
