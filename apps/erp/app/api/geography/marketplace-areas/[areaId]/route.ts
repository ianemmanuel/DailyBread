import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ areaId: string }> }

const path = (areaId: string) => `/admin/v1/geography/marketplace-areas/${encodeURIComponent(areaId)}`
const expire = (areaId: string) => ["marketplace-areas", `marketplace-area-${areaId}`]

export async function GET(req: NextRequest, { params }: Ctx) {
  const { areaId } = await params
  return proxyToBackend(req, path(areaId), { label: "marketplace-area" })
}

// Names, slug, timezone.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { areaId } = await params
  return proxyToBackend(req, path(areaId), { label: "marketplace-area", expire: expire(areaId) })
}

// A draft only; ?expectedUpdatedAt= travels in the query string.
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { areaId } = await params
  return proxyToBackend(req, path(areaId), { label: "marketplace-area", expire: expire(areaId) })
}
