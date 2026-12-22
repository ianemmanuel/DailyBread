import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PUT /api/merchants/operating-formats/[id]/countries/[countryId]: a country offers the format, or stops. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string; countryId: string }> }) {
  const { id, countryId } = await params
  return proxyToBackend(req, `/admin/v1/merchants/operating-formats/${encodeURIComponent(id)}/countries/${encodeURIComponent(countryId)}`, { label: "operating-format-country" })
}
