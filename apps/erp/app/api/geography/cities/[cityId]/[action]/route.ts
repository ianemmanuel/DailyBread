import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// POST activate | deactivate. Both need expectedUpdatedAt; deactivate also a reason.
const ACTIONS = new Set(["activate", "deactivate"])

export async function POST(
  req: NextRequest,
  { params }: { params: Promise<{ cityId: string; action: string }> },
) {
  const { cityId, action } = await params
  if (!ACTIONS.has(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/geography/cities/${encodeURIComponent(cityId)}/${action}`, {
    label : "city-action",
    expire: ["cities", `city-${cityId}`],
  })
}
