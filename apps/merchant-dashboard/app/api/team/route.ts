import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

// GET /api/team: the merchant's members (served by the Go backend; MERCHANT_ADMIN only).
export async function GET() {
  return proxyBackendCall(() => backendFetch<unknown>("/merchant/v1/members"))
}
