import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { OutletApplicationDetail } from "@repo/types/merchant-app"

//* The only way an outlet comes to exist, or a closed one comes back.
export async function POST(req: NextRequest) {
  const body = await req.json()
  return proxyBackendCall(() =>
    backendFetch<OutletApplicationDetail>("/merchant/v1/outlet-applications", { method: "POST", body: JSON.stringify(body) }),
  )
}
