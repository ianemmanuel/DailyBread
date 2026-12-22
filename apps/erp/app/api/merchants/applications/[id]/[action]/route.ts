import { NextRequest, NextResponse } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

const ACTIONS = ["claim", "review", "approve", "reject", "needs-revision", "reassign", "escalate", "flag-risk"]

/** POST /api/merchants/applications/[id]/[action]: the merchant application review actions (Go backend). */
export async function POST(req: NextRequest, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params
  if (!ACTIONS.includes(action)) return NextResponse.json({ message: "Invalid action" }, { status: 400 })
  return proxyToBackend(req, `/admin/v1/merchants/applications/${encodeURIComponent(id)}/${action}`, {
    expire: ["merchant-applications", "merchant-accounts"],
    label : "merchant-application-action",
  })
}
