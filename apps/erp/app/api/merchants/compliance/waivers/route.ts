import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/compliance/waivers */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/compliance/waivers", { expire: ["merchant-outlets-admin"], label: "compliance-waiver-create" })
}
