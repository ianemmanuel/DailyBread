import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/outlet-applications/[id]/requirements */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-applications/${encodeURIComponent(id)}/requirement-sets`, { label: "outlet-applications-requirement-sets" })
}

/** POST /api/merchants/outlet-applications/[id]/requirements */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-applications/${encodeURIComponent(id)}/reevaluate-requirements`, { expire: ["outlet-applications"], label: "outlet-applications-reevaluate" })
}
