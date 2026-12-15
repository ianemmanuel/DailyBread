import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// Operational zones (geography slice 6): served by the Go backend through the
// gateway (/api/admin/v1/geography/*). The backend decides scope, permission
// and refusals.
const BASE = "/admin/v1/geography/operational-zones"

export function GET(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "operational-zones" })
}

export function POST(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "operational-zones", expire: ["operational-zones", "marketplace-areas"] })
}
