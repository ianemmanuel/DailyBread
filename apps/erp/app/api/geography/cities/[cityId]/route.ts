import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

// One city: read, and PATCH (name and map centre only; the body carries
// expectedUpdatedAt and the backend refuses `status`).
type Ctx = { params: Promise<{ cityId: string }> }

export async function GET(req: NextRequest, { params }: Ctx) {
  const { cityId } = await params
  return proxyToBackend(req, `/admin/v1/geography/cities/${encodeURIComponent(cityId)}`, { label: "city" })
}

export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { cityId } = await params
  return proxyToBackend(req, `/admin/v1/geography/cities/${encodeURIComponent(cityId)}`, {
    label : "city",
    expire: ["cities", `city-${cityId}`],
  })
}
