import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/outlets/[outletId]/inspections/inspectors */
export async function GET(req: NextRequest, { params }: { params: Promise<{ outletId: string }> }) {
  const { outletId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlets/${encodeURIComponent(outletId)}/inspections/inspectors`, { label: "inspection-inspectors" })
}
