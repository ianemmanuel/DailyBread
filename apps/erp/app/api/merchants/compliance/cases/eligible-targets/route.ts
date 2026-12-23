import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/merchants/compliance/cases/eligible-targets */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/compliance/cases/eligible-targets", { label: "compliance-case-targets" })
}
