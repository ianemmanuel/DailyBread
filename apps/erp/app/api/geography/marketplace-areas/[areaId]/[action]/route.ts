import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ areaId: string; action: string }> }

// Each sub-resource with the one method the backend serves it on.
const METHODS: Record<string, string> = {
  history  : "GET",
  boundary : "PUT",
  policy   : "PATCH",
  authorize: "POST",
  retire   : "POST",
}

async function handle(req: NextRequest, { params }: Ctx) {
  const { areaId, action } = await params
  if (METHODS[action] !== req.method.toUpperCase()) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }
  return proxyToBackend(req, `/admin/v1/geography/marketplace-areas/${encodeURIComponent(areaId)}/${action}`, {
    label: `marketplace-area-${action}`,
    expire: ["marketplace-areas", `marketplace-area-${areaId}`],
  })
}

export { handle as GET, handle as PUT, handle as PATCH, handle as POST }
