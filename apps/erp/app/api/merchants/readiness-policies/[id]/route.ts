import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PUT /api/merchants/readiness-policies/[id]: states every level again. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/readiness-policies/${encodeURIComponent(id)}`, { label: "readiness-policy-update" })
}
