import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ zoneId: string }> }

const path = (zoneId: string) => `/admin/v1/geography/operational-zones/${encodeURIComponent(zoneId)}`
const expire = (zoneId: string) => ["operational-zones", `operational-zone-${zoneId}`]

export async function GET(req: NextRequest, { params }: Ctx) {
  const { zoneId } = await params
  return proxyToBackend(req, path(zoneId), { label: "operational-zone" })
}

// Names.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { zoneId } = await params
  return proxyToBackend(req, path(zoneId), { label: "operational-zone", expire: expire(zoneId) })
}

// A draft that was never active; ?expectedUpdatedAt= travels in the query string.
export async function DELETE(req: NextRequest, { params }: Ctx) {
  const { zoneId } = await params
  return proxyToBackend(req, path(zoneId), { label: "operational-zone", expire: expire(zoneId) })
}
