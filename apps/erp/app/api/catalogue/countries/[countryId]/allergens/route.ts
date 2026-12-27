import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** PUT /api/catalogue/countries/[countryId]/allergens: the country's whole list. */
export async function PUT(req: NextRequest, { params }: { params: Promise<{ countryId: string }> }) {
  const { countryId } = await params
  return proxyToBackend(req, `/admin/v1/catalogue/countries/${encodeURIComponent(countryId)}/allergens`, { label: "country-allergens" })
}
