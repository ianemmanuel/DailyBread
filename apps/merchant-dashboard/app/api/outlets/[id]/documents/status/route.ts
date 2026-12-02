import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { OutletDocumentStatusRow } from "@repo/types/merchant-app"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyBackendCall(() =>
    backendFetch<OutletDocumentStatusRow[]>(`/merchant/v1/outlets/${id}/documents/status`),
  )
}
