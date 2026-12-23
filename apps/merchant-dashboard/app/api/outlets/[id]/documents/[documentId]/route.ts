import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

/** A link to one of the outlet's documents, valid for a few minutes. */
export async function GET(_req: Request, { params }: { params: Promise<{ id: string; documentId: string }> }) {
  const { id, documentId } = await params
  return proxyBackendCall(() =>
    backendFetch<{ url: string }>(`/merchant/v1/outlets/${encodeURIComponent(id)}/documents/${encodeURIComponent(documentId)}/preview`),
  )
}
