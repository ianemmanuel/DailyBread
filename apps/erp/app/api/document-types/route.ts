import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/document-types */
export async function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/document-types", { expire: ["document-types"], label: "document-type-create" })
}
