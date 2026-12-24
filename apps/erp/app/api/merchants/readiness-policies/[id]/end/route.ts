import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/readiness-policies/[id]/end */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/readiness-policies/${encodeURIComponent(id)}/end`, { label: "readiness-policy-end" })
}
