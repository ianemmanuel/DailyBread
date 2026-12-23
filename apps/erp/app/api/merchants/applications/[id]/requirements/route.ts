import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/applications/[id]/requirements */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/applications/${encodeURIComponent(id)}/requirement-sets`, { label: "applications-requirement-sets" })
}

/** POST /api/merchants/applications/[id]/requirements */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/applications/${encodeURIComponent(id)}/reevaluate-requirements`, { expire: ["merchant-applications"], label: "applications-reevaluate" })
}
