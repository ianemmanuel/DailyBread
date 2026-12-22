import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { OutletApplicationDetail } from "@repo/types/merchant-app"

export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch<OutletApplicationDetail>(`/merchant/v1/outlet-applications/${encodeURIComponent(id)}`, {
      method: "PATCH", body: JSON.stringify(body),
    }),
  )
}
