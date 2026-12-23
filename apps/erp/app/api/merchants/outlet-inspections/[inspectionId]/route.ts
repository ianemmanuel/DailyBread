import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/outlet-inspections/[inspectionId] */
export async function GET(req: NextRequest, { params }: { params: Promise<{ inspectionId: string }> }) {
  const { inspectionId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-inspections/${encodeURIComponent(inspectionId)}`, { label: "inspection-detail" })
}

/** PATCH /api/merchants/outlet-inspections/[inspectionId] */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ inspectionId: string }> }) {
  const { inspectionId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/outlet-inspections/${encodeURIComponent(inspectionId)}`, { expire: ["outlet-inspections-admin"], label: "inspection-reassign" })
}
