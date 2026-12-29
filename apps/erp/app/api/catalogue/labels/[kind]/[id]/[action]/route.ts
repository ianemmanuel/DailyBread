import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ kind: string; id: string; action: string }> }

/** POST /api/catalogue/labels/MENU|SECTION/[id]/approve|send-back: the verdict on a menu's or a section's words. */
export async function POST(req: NextRequest, { params }: Ctx) {
  const { kind, id, action } = await params
  if (!["MENU", "SECTION"].includes(kind) || !["approve", "send-back"].includes(action)) {
    return NextResponse.json({ message: "Unknown action" }, { status: 404 })
  }
  return proxyToBackend(req, `/admin/v1/catalogue/labels/${kind}/${encodeURIComponent(id)}/${action}`, { label: "catalogue-decision" })
}
