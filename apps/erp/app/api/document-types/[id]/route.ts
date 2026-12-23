import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PATCH /api/document-types/[id] */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/document-types/${encodeURIComponent(id)}`, { expire: ["document-types"], label: "document-type-update" })
}
