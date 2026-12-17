import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

export function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/geography/cities/leaderboard", { label: "cities-leaderboard" })
}
