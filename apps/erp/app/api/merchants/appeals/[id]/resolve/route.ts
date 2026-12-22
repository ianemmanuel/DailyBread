import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/**
 * PATCH /api/merchants/appeals/[id]/resolve
 * Body: { outcome, resolutionNote?, sameReviewerJustification? }. Overturning a suspension reinstates the merchant.
 */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/appeals/${encodeURIComponent(id)}/resolve`, { expire: ["merchant-appeals", "merchant-accounts"], label: "merchant-appeal-resolve" })
}
