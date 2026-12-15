import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// The location check (geography slice 8): served by the Go backend through
// the gateway (/api/admin/v1/geography/*). Read-only; the backend decides
// permission, scope and every outcome, and this proxy forwards the query
// string (latitude, longitude, at) unchanged.
export function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/geography/check", { label: "geography-check" })
}
