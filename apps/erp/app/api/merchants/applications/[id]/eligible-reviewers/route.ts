import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/applications/[id]/eligible-reviewers?for=reassign|escalate */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/applications/${encodeURIComponent(id)}/eligible-reviewers`, { label: "merchant-application-reviewers" })
}
