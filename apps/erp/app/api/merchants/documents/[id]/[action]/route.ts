import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

const GET_ACTIONS = ["signed-url", "history"]

const POST_ACTIONS = ["approve", "reject", "invalidate"]

/** GET /api/merchants/documents/[id]/(signed-url | history) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params
  if (!GET_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/documents/${encodeURIComponent(id)}/${action}`, { label: "documents-read" })
}

/** POST /api/merchants/documents/[id]/(approve | reject | invalidate) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params
  if (!POST_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/documents/${encodeURIComponent(id)}/${action}`, { expire: ["merchant-applications", "outlet-applications", "merchant-outlets-admin"], label: "documents-decision" })
}
