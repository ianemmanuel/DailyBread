import { beforeEach, describe, expect, it, vi } from "vitest"

/*
 * GET /admin/v1/finance/cities (listCitiesForFinance). Geography slice 12
 * dropped City.slug; the list is id, name and the active-outlet count, and the
 * ERP filters outlets by the city id.
 */

const cityFindMany = vi.fn()
const groupBy = vi.fn()

vi.mock("@repo/db", () => ({
  prisma: { city: { findMany: cityFindMany }, outlet: { groupBy } },
  OutletAdminStatus: { ACTIVE: "ACTIVE" },
  GeoStatus: { ACTIVE: "ACTIVE" },
}))
vi.mock("../helpers/get-country-id.helper", () => ({ getCountryIdFromSlug: async () => "country-1" }))
vi.mock("./admin.merchant.service", () => ({ buildMerchantScopeFilter: () => ({}) }))

const { listCitiesForFinance } = await import("./admin.finance.service")

const scope = { isGlobal: true, countryIds: [], marketplaceAreaIds: [], marketCountryId: null } as never

beforeEach(() => { cityFindMany.mockReset(); groupBy.mockReset() })

describe("listCitiesForFinance", () => {
  it("selects only the locality's id and name (no legacy slug) and adds outlet counts", async () => {
    cityFindMany.mockResolvedValue([{ id: "c1", name: "Alpha" }, { id: "c2", name: "Beta" }])
    groupBy.mockResolvedValue([{ cityId: "c1", _count: 3 }])

    const out = await listCitiesForFinance(scope, "kenya")

    expect(cityFindMany.mock.calls[0]![0].select).toEqual({ id: true, name: true })
    expect(out).toEqual([
      { id: "c1", name: "Alpha", outletCount: 3 },
      { id: "c2", name: "Beta", outletCount: 0 },
    ])
    for (const c of out) expect(c).not.toHaveProperty("slug")
  })

  it("asks for no outlet counts when the country has no active city", async () => {
    cityFindMany.mockResolvedValue([])
    expect(await listCitiesForFinance(scope, "kenya")).toEqual([])
    expect(groupBy).not.toHaveBeenCalled()
  })
})
