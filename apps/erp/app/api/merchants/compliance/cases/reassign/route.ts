import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/cases/reassign */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/compliance/cases/reassign", { label: "compliance-case-reassign" })
}
