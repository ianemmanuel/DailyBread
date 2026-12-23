import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/waivers/[id]/revoke */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/compliance/waivers/${encodeURIComponent(id)}/revoke`, { expire: ["merchant-outlets-admin"], label: "compliance-waiver-revoke" })
}
