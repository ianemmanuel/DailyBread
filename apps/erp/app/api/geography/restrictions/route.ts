import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// Geographic restrictions (geography slice 7): served by the Go backend
// through the gateway (/api/admin/v1/geography/*). The backend decides scope,
// permission and refusals.
const BASE = "/admin/v1/geography/restrictions"

export function GET(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "restrictions" })
}

export function POST(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "restrictions", expire: ["restrictions"] })
}
