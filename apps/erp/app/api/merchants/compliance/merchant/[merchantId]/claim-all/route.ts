import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/merchant/[merchantId]/claim-all */
export async function POST(req: NextRequest, { params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/compliance/merchant/${encodeURIComponent(merchantId)}/claim-all`, { label: "compliance-claim-all" })
}
