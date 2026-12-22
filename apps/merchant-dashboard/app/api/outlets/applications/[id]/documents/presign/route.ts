import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch(`/merchant/v1/documents/outlet-applications/${encodeURIComponent(id)}/presign`, {
      method: "POST", body: JSON.stringify(body),
    }),
  )
}
