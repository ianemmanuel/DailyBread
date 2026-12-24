import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/readiness-policies */
export function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/readiness-policies", { label: "readiness-policy-create" })
}
