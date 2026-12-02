import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { revalidateMenuItem } from "@/lib/merchant/menu"

export async function GET(req: NextRequest) {
  const qs = req.nextUrl.searchParams.toString()
  return proxyBackendCall(() => backendFetch(`/merchant/v1/menu/items${qs ? `?${qs}` : ""}`))
}

export async function POST(req: NextRequest) {
  const body = await req.json()
  const res = await proxyBackendCall(() =>
    backendFetch("/merchant/v1/menu/items", { method: "POST", body: JSON.stringify(body) }),
  )
  if (res.ok) revalidateMenuItem()
  return res
}
