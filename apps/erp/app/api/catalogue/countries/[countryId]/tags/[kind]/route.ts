import { NextResponse, type NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"
import { isOfferedList } from "@/lib/catalogue-lists"

/** PUT /api/catalogue/countries/[countryId]/tags/cuisines | dietary-tags: offer them all there, or none. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ countryId: string; kind: string }> }) {
  const { countryId, kind } = await params
  if (!isOfferedList(kind)) return NextResponse.json({ message: "Unknown list" }, { status: 404 })
  return proxyToBackend(req, `/admin/v1/catalogue/countries/${encodeURIComponent(countryId)}/${kind}`, { label: "food-tag-country-all" })
}
