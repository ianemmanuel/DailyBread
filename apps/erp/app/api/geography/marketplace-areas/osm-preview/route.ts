import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// ?countryId=&q= — an OpenStreetMap boundary suggestion; writes nothing.
export function GET(req: NextRequest) {
  return proxyToBackend(req, "/admin/v1/geography/marketplace-areas/osm-preview", { label: "marketplace-areas-osm" })
}
