import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import type { MerchantType } from "@repo/types/merchant-app"

// Admin-curated reference data — active merchant types change rarely, so
// a short revalidation window is safe and skips the backend round trip.
export async function GET(req: NextRequest) {
  const countryId = req.nextUrl.searchParams.get("countryId")

  return proxyBackendCall(() =>
    backendFetch<{ merchantTypes: MerchantType[] }>(
      `/meta/v1/merchant-types${countryId ? `?countryId=${encodeURIComponent(countryId)}` : ""}`,
      { revalidate: 300 },
    ),
  )
}
