import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/outlet-inspections/[inspectionId]/photos/[photoId]/signed-url */
export async function GET(req: NextRequest, { params }: { params: Promise<{ inspectionId: string; photoId: string }> }) {
  const { inspectionId, photoId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-inspections/${encodeURIComponent(inspectionId)}/photos/${encodeURIComponent(photoId)}/signed-url`, { label: "inspection-photo-open" })
}
