import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

// POST /api/team/leave: the signed-in member leaves (never the last MERCHANT_ADMIN)
export async function POST() {
  return proxyBackendCall(() => backendFetch<unknown>("/merchant/v1/members/leave", { method: "POST", body: "{}" }))
}
