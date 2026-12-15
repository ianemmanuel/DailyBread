import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ zoneId: string; action: string }> }

// Each sub-resource with the one method the backend serves it on.
const METHODS: Record<string, string> = {
  history     : "GET",
  boundary    : "PUT",
  capabilities: "PATCH",
  activate    : "POST",
  deactivate  : "POST",
  retire      : "POST",
}

async function handle(req: NextRequest, { params }: Ctx) {
  const { zoneId, action } = await params
  if (METHODS[action] !== req.method.toUpperCase()) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }
  return proxyToBackend(req, `/admin/v1/geography/operational-zones/${encodeURIComponent(zoneId)}/${action}`, {
    label: `operational-zone-${action}`,
    expire: ["operational-zones", `operational-zone-${zoneId}`],
  })
}

export { handle as GET, handle as PUT, handle as PATCH, handle as POST }
