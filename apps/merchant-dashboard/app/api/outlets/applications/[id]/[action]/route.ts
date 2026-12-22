import { NextResponse } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"

const ACTIONS = ["submit", "withdraw"]

export async function POST(_req: Request, { params }: { params: Promise<{ id: string; action: string }> }) {
  const { id, action } = await params
  if (!ACTIONS.includes(action)) {
    return NextResponse.json({ status: "error", message: "Not found", code: "NOT_FOUND" }, { status: 404 })
  }
  return proxyBackendCall(() =>
    backendFetch(`/merchant/v1/outlet-applications/${encodeURIComponent(id)}/${action}`, { method: "POST" }),
  )
}
