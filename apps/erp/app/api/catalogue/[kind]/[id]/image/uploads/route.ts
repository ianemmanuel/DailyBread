import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/catalogue/cuisines/[id]/image/uploads: where the browser puts the file. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string }> }) {
  const { kind, id } = await params
  if (kind !== "cuisines") return NextResponse.json({ message: "Only a cuisine has a picture" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/cuisines/${encodeURIComponent(id)}/image/uploads`, { label: "cuisine-upload" })
}
