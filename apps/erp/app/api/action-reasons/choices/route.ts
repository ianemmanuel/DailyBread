import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** What may be given as the reason for ?action= in ?countryId=. */
export function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/action-reasons/choices", { label: "action-reason-choices" })
}
