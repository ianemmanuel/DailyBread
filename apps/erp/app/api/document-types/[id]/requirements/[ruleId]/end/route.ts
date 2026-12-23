import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/document-types/[id]/requirements/[ruleId]/end */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; ruleId: string }> }) {
  const { id, ruleId } = await params
  return proxyToBackend(req, `/admin/v1/document-types/${encodeURIComponent(id)}/requirements/${encodeURIComponent(ruleId)}/end`, { expire: ["document-types"], label: "document-requirement-end" })
}
