import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/merchants/appeals: log an appeal raised through another channel. */
export function POST(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/merchants/appeals", { expire: ["merchant-appeals"], label: "merchant-appeal-log" })
}
