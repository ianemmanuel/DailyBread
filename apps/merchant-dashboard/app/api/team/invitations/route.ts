import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

// POST /api/team/invitations { email, role, outletScope, outletIds }
export async function POST(req: NextRequest) {
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch<unknown>("/merchant/v1/members/invitations", { method: "POST", body: JSON.stringify(body) }),
  )
}
