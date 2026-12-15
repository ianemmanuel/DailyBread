import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ id: string; action: string }> }

// Each sub-resource with the one method the backend serves it on.
const METHODS: Record<string, string> = {
  history: "GET",
  lift   : "POST",
}

async function handle(req: NextRequest, { params }: Ctx) {
  const { id, action } = await params
  if (METHODS[action] !== req.method.toUpperCase()) {
    return NextResponse.json({ message: "Not found" }, { status: 404 })
  }
  return proxyToBackend(req, `/admin/v1/geography/restrictions/${encodeURIComponent(id)}/${action}`, {
    label: `restriction-${action}`,
    expire: ["restrictions", `restriction-${id}`],
  })
}

export { handle as GET, handle as POST }
