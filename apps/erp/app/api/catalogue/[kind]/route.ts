import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/catalogue/item-types | allergens: a new entry of a platform list. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string }> }) {
  const { kind } = await params
  if (kind !== "item-types" && kind !== "allergens") return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}`, { label: "catalogue-list-create" })
}
