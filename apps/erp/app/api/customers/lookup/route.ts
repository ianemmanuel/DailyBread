import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/customers/lookup {email} or {phone}: exact, and recorded by the backend. */
export function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/customers/lookup", { label: "customer-lookup" })
}
