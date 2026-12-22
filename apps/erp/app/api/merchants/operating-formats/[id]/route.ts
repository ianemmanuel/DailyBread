import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PATCH /api/merchants/operating-formats/[id] */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/operating-formats/${encodeURIComponent(id)}`, { label: "operating-format-update" })
}
