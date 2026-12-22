import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { ChangeMerchantApplicationScopeRequest } from "@repo/types/merchant-app"

//* Destructive: only a draft that was never submitted, and its uploaded
//* documents go when the country or merchant type changes.
export async function PATCH(req: NextRequest) {
  const body = (await req.json()) as ChangeMerchantApplicationScopeRequest
  return proxyBackendCall(() =>
    backendFetch("/merchant/v1/application/change-scope", { method: "PATCH", body: JSON.stringify(body) }),
  )
}
