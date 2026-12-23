import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PUT /api/document-types/[id]/requirements/[ruleId]: its next version */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; ruleId: string }> }) {
  const { id, ruleId } = await params
  return proxyToBackend(req, `/admin/v1/document-types/${encodeURIComponent(id)}/requirements/${encodeURIComponent(ruleId)}`, { expire: ["document-types"], label: "document-requirement-edit" })
}
