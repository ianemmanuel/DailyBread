import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  return proxyToBackend(req, `/admin/v1/customers/accounts/${encodeURIComponent(id)}/reinstate`, { label: "customer-reinstate" })
}
