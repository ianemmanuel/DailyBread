import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

type Context = { params: Promise<{ id: string; documentId: string }> }

const path = (id: string, documentId: string) =>
  `/merchant/v1/documents/outlet-applications/${encodeURIComponent(id)}/${encodeURIComponent(documentId)}`

export async function GET(_req: Request, { params }: Context) {
  const { id, documentId } = await params
  return proxyBackendCall(() => backendFetch<{ url: string }>(`${path(id, documentId)}/preview`))
}

export async function DELETE(_req: Request, { params }: Context) {
  const { id, documentId } = await params
  return proxyBackendCall(() => backendFetch(path(id, documentId), { method: "DELETE" }))
}
