import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/merchant/[merchantId]/notify-payout: Finance's reminder (Express backend) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ merchantId: string }> }) {
  const { merchantId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/compliance/merchant/${encodeURIComponent(merchantId)}/notify-payout`, { label: "payout-account-notify" })
}
