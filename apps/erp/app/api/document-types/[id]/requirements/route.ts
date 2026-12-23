import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/document-types/[id]/requirements */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/document-types/${encodeURIComponent(id)}/requirements`, { expire: ["document-types"], label: "document-requirement-add" })
}
