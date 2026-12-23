import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

const POST_ACTIONS = ["start", "record", "cancel"]

/** POST /api/merchants/outlet-inspections/[inspectionId]/(start | record | cancel) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ inspectionId: string; action: string }> }) {
  const { inspectionId, action } = await params
  if (!POST_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/outlet-inspections/${encodeURIComponent(inspectionId)}/${action}`, { expire: ["merchant-outlets-admin", "outlet-inspections-admin"], label: "inspection-action" })
}
