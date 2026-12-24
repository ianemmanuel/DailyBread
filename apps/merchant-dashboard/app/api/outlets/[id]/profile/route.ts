import { NextRequest } from "next/server"
import { backendFetch } from "@/lib/api/server"
import { proxyBackendCall } from "@/lib/api/route-handler"
import { expireTags } from "@/lib/cache/expire"
import type { OutletProfile, SaveOutletProfileRequest } from "@repo/types/merchant-app"

//* PUT /api/outlets/[id]/profile — replaces what the outlet says in place of the business profile
export async function PUT(req: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const { id } = await params
  const b = (await req.json()) as SaveOutletProfileRequest

  return proxyBackendCall(async () => {
    const saved = await backendFetch<OutletProfile>(`/merchant/v1/outlets/${encodeURIComponent(id)}/profile`, {
      method: "PUT",
      body  : JSON.stringify({
        displayName: b.displayName, tagline: b.tagline, description: b.description, publicEmail: b.publicEmail, publicPhone: b.publicPhone,
        logoStorageKey: b.logoStorageKey, coverStorageKey: b.coverStorageKey,
        businessCategories: b.businessCategories, cuisines: b.cuisines, updatedAt: b.updatedAt,
      }),
    })
    // Its words are screened, so the outlet's review may have changed.
    expireTags("merchant-outlets")
    return saved
  })
}
