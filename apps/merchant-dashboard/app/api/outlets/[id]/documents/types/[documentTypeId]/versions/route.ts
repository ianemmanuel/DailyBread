import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { ComplianceDocument } from "@repo/types/merchant-app"

export async function GET(_req: Request, { params }: { params: Promise<{ id: string; documentTypeId: string }> }) {
  const { id, documentTypeId } = await params
  return proxyBackendCall(() =>
    backendFetch<ComplianceDocument[]>(`/merchant/v1/outlets/${encodeURIComponent(id)}/documents/types/${encodeURIComponent(documentTypeId)}/versions`),
  )
}
