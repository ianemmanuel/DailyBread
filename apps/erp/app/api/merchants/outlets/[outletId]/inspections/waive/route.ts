import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/outlets/[outletId]/inspections/waive */
export async function POST(req: NextRequest, { params }: { params: Promise<{ outletId: string }> }) {
  const { outletId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlets/${encodeURIComponent(outletId)}/inspections/waive`, { expire: ["merchant-outlets-admin", "outlet-inspections-admin"], label: "inspection-waive" })
}
