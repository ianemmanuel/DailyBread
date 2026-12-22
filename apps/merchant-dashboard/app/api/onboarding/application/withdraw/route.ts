import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

export async function POST() {
  return proxyBackendCall(() => backendFetch("/merchant/v1/application/withdraw", { method: "POST" }))
}
