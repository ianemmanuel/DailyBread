import { NextRequest } from "next/server"
import { proxyToBackend } from "@/lib/api/proxy"

type Ctx = { params: Promise<{ id: string }> }

const path = (id: string) => `/admin/v1/geography/restrictions/${encodeURIComponent(id)}`

export async function GET(req: NextRequest, { params }: Ctx) {
  const { id } = await params
  return proxyToBackend(req, path(id), { label: "restriction" })
}

// Modify while scheduled or active. There is no DELETE: restrictions are kept.
export async function PATCH(req: NextRequest, { params }: Ctx) {
  const { id } = await params
  return proxyToBackend(req, path(id), { label: "restriction", expire: ["restrictions", `restriction-${id}`] })
}
