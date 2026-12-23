import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/outlet-inspections/[inspectionId]/photos/presign */
export async function POST(req: NextRequest, { params }: { params: Promise<{ inspectionId: string }> }) {
  const { inspectionId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-inspections/${encodeURIComponent(inspectionId)}/photos/presign`, { label: "inspection-photo-presign" })
}
