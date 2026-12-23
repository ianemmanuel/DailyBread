import { adminFetch } from "@/lib/api"
import type { OperatingFormatList } from "@/types/review.types"
import type { MerchantTypeListResult } from "@/types/merchant-type.types"

export interface RequirementChoices {
  merchantTypes   : { id: string; name: string }[]
  cities          : { id: string; name: string }[]
  operatingFormats: { id: string; name: string }[]
}

/** What a requirement can be narrowed to in one country. A list the viewer may not read is empty. */
export async function requirementChoices(countryId: string): Promise<RequirementChoices> {
  const [types, cities, formats] = await Promise.all([
    adminFetch<MerchantTypeListResult>(`/admin/v1/merchant-types?countryId=${countryId}&pageSize=200`, { next: { revalidate: 120, tags: [`merchant-types-${countryId}`] } }).catch(() => null),
    adminFetch<{ items: { id: string; name: string }[] }>(`/admin/v1/geography/cities?countryId=${countryId}&status=ACTIVE&pageSize=200`, { cache: "no-store" }).catch(() => null),
    adminFetch<OperatingFormatList>("/admin/v1/merchants/operating-formats", { cache: "no-store" }).catch(() => null),
  ])
  const pick = (x: { id: string; name: string }) => ({ id: x.id, name: x.name })
  return {
    merchantTypes   : (types?.merchantTypes ?? []).map(pick),
    cities          : (cities?.items ?? []).map(pick),
    operatingFormats: (formats?.formats ?? []).filter((f) => f.status === "ACTIVE" && (f.countries ?? []).some((c) => c.id === countryId && c.status === "ACTIVE")).map(pick),
  }
}
