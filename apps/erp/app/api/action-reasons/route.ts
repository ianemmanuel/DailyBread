import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

export function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/action-reasons", { label: "action-reason-create" })
}
