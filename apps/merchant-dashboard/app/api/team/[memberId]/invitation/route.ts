import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

type Ctx = { params: Promise<{ memberId: string }> }

// POST /api/team/:memberId/invitation: resend
export async function POST(_req: NextRequest, { params }: Ctx) {
  const { memberId } = await params
  return proxyBackendCall(() =>
    backendFetch<unknown>(`/merchant/v1/members/${encodeURIComponent(memberId)}/invitation/resend`, { method: "POST", body: "{}" }),
  )
}

// DELETE /api/team/:memberId/invitation: revoke
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { memberId } = await params
  return proxyBackendCall(() =>
    backendFetch<unknown>(`/merchant/v1/members/${encodeURIComponent(memberId)}/invitation`, { method: "DELETE" }),
  )
}
