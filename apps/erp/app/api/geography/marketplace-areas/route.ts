import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// Marketplace areas (geography slice 5): served by the Go backend through the
// gateway (/api/admin/v1/geography/*). The backend decides scope and refusals.
const BASE = "/admin/v1/geography/marketplace-areas"

export function GET(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "marketplace-areas" })
}

export function POST(req: NextRequest) {
  return proxyToBackend(req, BASE, { label: "marketplace-areas", expire: ["marketplace-areas"] })
}
