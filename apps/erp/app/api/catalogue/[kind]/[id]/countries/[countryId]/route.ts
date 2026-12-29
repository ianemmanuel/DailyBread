import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"
import { isOfferedList } from "@/lib/catalogue-lists"

/** PUT /api/catalogue/cuisines | dietary-tags/[id]/countries/[countryId]: offer one there, or stop. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ kind: string; id: string; countryId: string }> }) {
  const { kind, id, countryId } = await params
  if (!isOfferedList(kind)) return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/${kind}/${encodeURIComponent(id)}/countries/${encodeURIComponent(countryId)}`, { label: "food-tag-country" })
}
