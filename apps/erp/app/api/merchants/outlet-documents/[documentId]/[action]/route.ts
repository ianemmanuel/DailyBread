import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

const GET_ACTIONS = ["signed-url", "history"]

const POST_ACTIONS = ["approve", "reject", "invalidate"]

/** GET /api/merchants/outlet-documents/[documentId]/(signed-url | history) */
export async function GET(req: NextRequest, { params }: { params: Promise<{ documentId: string; action: string }> }) {
  const { documentId, action } = await params
  if (!GET_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/outlet-documents/${encodeURIComponent(documentId)}/${action}`, { label: "outlet-documents-read" })
}

/** POST /api/merchants/outlet-documents/[documentId]/(approve | reject | invalidate) */
export async function POST(req: NextRequest, { params }: { params: Promise<{ documentId: string; action: string }> }) {
  const { documentId, action } = await params
  if (!POST_ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/outlet-documents/${encodeURIComponent(documentId)}/${action}`, { expire: ["merchant-applications", "outlet-applications", "merchant-outlets-admin"], label: "outlet-documents-decision" })
}
