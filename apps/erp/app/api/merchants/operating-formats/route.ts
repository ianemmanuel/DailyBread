import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/operating-formats: add a format to the global catalog. */
export function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/operating-formats", { label: "operating-format-create" })
}
