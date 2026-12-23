import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/outlets/[outletId]/inspections */
export async function POST(req: NextRequest, { params }: { params: Promise<{ outletId: string }> }) {
  const { outletId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlets/${encodeURIComponent(outletId)}/inspections`, { expire: ["merchant-outlets-admin", "outlet-inspections-admin"], label: "inspection-schedule" })
}
