import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/notify */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/compliance/notify", { label: "compliance-notify" })
}
