import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PATCH /api/catalogue/item-types | allergens/[id]: rename, order, withdraw or restore an entry. */
export async function PATCH(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params
  if (kind !== "item-types" && kind !== "allergens") return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}/${encodeURIComponent(id)}`, { label: "catalogue-list-update" })
}
