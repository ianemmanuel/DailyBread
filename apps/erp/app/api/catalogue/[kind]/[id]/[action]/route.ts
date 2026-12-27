import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/*
 * Every decision on the catalogue: POST with the state it was made on. One
 * handler, because they share a shape. The list only says what exists; the
 * backend decides permission, scope and the transition.
 */
const ACTIONS: Record<string, readonly string[]> = {
  items            : ["approve", "send-back", "status"],
  "modifier-groups": ["approve", "send-back"],
  "add-ons"        : ["approve", "send-back"],
  offerings        : ["hide", "unhide", "suspend", "reinstate", "escalate"],
  escalations      : ["resolve"],
}

type Ctx = { params: Promise<{ kind: string; id: string; action: string }> }

const missing = () => NextResponse.json({ message: "Unknown action" }, { status: 404 })

export async function POST(req: NextRequest, { params }: Ctx) {
  const { kind, id, action } = await params
  if (!Object.hasOwn(ACTIONS, kind) || !ACTIONS[kind]!.includes(action)) return missing()
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}/${encodeURIComponent(id)}/${action}`, { label: "catalogue-decision" })
}

export async function GET(req: NextRequest, { params }: Ctx) {
  const { kind, id, action } = await params
  if (kind !== "offerings" || action !== "escalation-recipients") return missing()
  return proxyToBackend(req, `/admin/v1/catalogue/offerings/${encodeURIComponent(id)}/${action}`, { label: "catalogue-recipients" })
}
