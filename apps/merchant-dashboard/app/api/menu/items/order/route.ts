import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { revalidateMenuItem } from "@/lib/merchant/menu"

/** Dishes within one section, or the unsectioned bucket when sectionId is null. */
export async function PUT(req: NextRequest) {
  const body = await req.json()
  const res = await proxyBackendCall(() =>
    backendFetch("/merchant/v1/menu/items/order", { method: "PUT", body: JSON.stringify(body) }),
  )
  if (res.ok) revalidateMenuItem()
  return res
}
