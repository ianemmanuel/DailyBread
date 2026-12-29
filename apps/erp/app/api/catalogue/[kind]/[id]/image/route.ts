import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/* /api/catalogue/cuisines/[id]/image: PUT publishes an upload or changes the
 * description, DELETE removes the picture. Both carry the version it was seen at. */
async function forward(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params
  if (kind !== "cuisines") return NextResponse.json({ message: "Only a cuisine has a picture" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/cuisines/${encodeURIComponent(id)}/image`, { label: "cuisine-image" })
}

export { forward as PUT, forward as DELETE }
