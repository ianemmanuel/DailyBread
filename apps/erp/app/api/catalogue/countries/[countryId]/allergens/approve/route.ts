import type { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

/** POST /api/catalogue/countries/[countryId]/allergens/approve: with the source relied on. */
export async function POST(req: NextRequest, { params }: { params: Promise<{ countryId: string }> }) {
  const { countryId } = await params
  return proxyToBackend(req, `/admin/v1/catalogue/countries/${encodeURIComponent(countryId)}/allergens/approve`, { label: "country-allergens-approve" })
}
