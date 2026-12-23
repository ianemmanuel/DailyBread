import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/cases/escalate */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/compliance/cases/escalate", { label: "compliance-case-escalate" })
}
