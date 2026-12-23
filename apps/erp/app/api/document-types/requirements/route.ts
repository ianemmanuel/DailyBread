import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** GET /api/document-types/requirements: what a merchant or outlet with these facts is asked for now */
export async function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/document-types/requirements", { label: "document-requirements-preview" })
}
