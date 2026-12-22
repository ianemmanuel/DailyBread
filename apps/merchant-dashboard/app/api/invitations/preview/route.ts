import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

// POST /api/invitations/preview { token }
export async function POST(req: NextRequest) {
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch<unknown>("/merchant/v1/invitations/preview", { method: "POST", body: JSON.stringify({ token: body?.token }) }),
  )
}
