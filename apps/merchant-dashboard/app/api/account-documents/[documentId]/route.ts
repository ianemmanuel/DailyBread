import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

/** A link to one of the merchant's documents, valid for a few minutes. */
export async function GET(_req: Request, { params }: { params: Promise<{ documentId: string }> }) {
  const { documentId } = await params
  return proxyBackendCall(() => backendFetch<{ url: string }>(`/merchant/v1/account-documents/${encodeURIComponent(documentId)}/preview`))
}
