import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { ComplianceDocument } from "@repo/types/merchant-app"

export async function GET(_req: Request, { params }: { params: Promise<{ documentTypeId: string }> }) {
  const { documentTypeId } = await params
  return proxyBackendCall(() => backendFetch<ComplianceDocument[]>(`/merchant/v1/account-documents/types/${encodeURIComponent(documentTypeId)}/versions`))
}
