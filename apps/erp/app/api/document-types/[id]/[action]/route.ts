import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

const PATCH_ACTIONS = ["activate", "deactivate", "scope"]

/** PATCH /api/document-types/[id]/(activate | deactivate | scope) */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params
  if (!PATCH_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/document-types/${encodeURIComponent(id)}/${action}`, { expire: ["document-types"], label: "document-type-status" })
}
