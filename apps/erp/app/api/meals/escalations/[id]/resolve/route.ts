import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/merchants/meals/escalations/${encodeURIComponent(id)}/resolve`, {
    label: "meal-escalation-resolve",
  })
}
