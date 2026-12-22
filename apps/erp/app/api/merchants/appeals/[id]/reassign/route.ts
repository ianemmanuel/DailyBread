import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/**
 * POST /api/merchants/appeals/[id]/reassign
 */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/appeals/${encodeURIComponent(id)}/reassign`, { expire: ["merchant-appeals"], label: "merchant-appeal-reassign" })
}
