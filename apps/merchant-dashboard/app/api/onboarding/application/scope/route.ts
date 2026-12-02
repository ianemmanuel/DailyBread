import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantApplicationDetail, ChangeMerchantApplicationScopeRequest } from "@repo/types/merchant-app"

//* Destructive — DRAFT-only, clears uploaded documents if country/merchant
//* type actually changes. See merchant.application.service.ts's changeApplicationScope.
export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as ChangeMerchantApplicationScopeRequest

  return proxyBackendCall(() =>
    backendFetch<{ application: MerchantApplicationDetail; documentsCleared: boolean }>(
      "/merchant/v1/application/change-scope",
      { method: "PATCH", body: JSON.stringify(body) },
    ),
  )
}
