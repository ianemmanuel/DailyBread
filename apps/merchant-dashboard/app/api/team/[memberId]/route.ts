import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

type Ctx = { params: Promise<{ memberId: string }> }

// PATCH /api/team/:memberId { role, outletScope, outletIds }
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { memberId } = await params
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch<unknown>(`/merchant/v1/members/${encodeURIComponent(memberId)}`, { method: "PATCH", body: JSON.stringify(body) }),
  )
}

// DELETE /api/team/:memberId: remove an active member
export async function DELETE(_req: NextRequest, { params }: Ctx) {
  const { memberId } = await params
  return proxyBackendCall(() =>
    backendFetch<unknown>(`/merchant/v1/members/${encodeURIComponent(memberId)}`, { method: "DELETE" }),
  )
}
